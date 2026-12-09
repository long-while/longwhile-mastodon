# frozen_string_literal: true

class Form::NotificationSettings
  include ActiveModel::Model

  POLICY_FIELDS = %i(for_not_following for_not_followers for_new_accounts).freeze
  BOOLEAN_FIELDS = [:sound, *POLICY_FIELDS, :suppress_push_while_active].freeze

  SOUND_DEFAULT_OFF = %w(follow_request).freeze

  MANAGED_KEYS = %w(sounds suppressPushWhileActive).freeze
  REVISION_KEY = 'settingsPageRevision'

  attr_reader(*BOOLEAN_FIELDS)

  def initialize(user:, policy:)
    super()
    @user = user
    @policy = policy
    @web_setting = Web::Setting.where(user: user).first_or_initialize(user: user)
    load_current_values
  end

  def persisted?
    true
  end

  def assign(params)
    submitted = normalize(params)

    POLICY_FIELDS.each { |field| assign_policy(field, submitted[field]) }
    assign_sounds(submitted[:sound])
    assign_suppress(submitted[:suppress_push_while_active])
  end

  def save!
    @policy.save! if @policy.new_record? || @policy.changed?
    @web_setting.save! if @web_setting.changed?
  end

  def self.sound_types
    Notification::TYPES.map(&:to_s)
  end

  private

  def load_current_values
    POLICY_FIELDS.each { |field| instance_variable_set(:"@#{field}", @policy.public_send(field) == 'accept') }
    @sound = self.class.sound_types.any? { |type| sound_on?(type) }
    @suppress_push_while_active = notifications_data['suppressPushWhileActive'] != false
  end

  def normalize(params)
    return {} if params.blank?

    BOOLEAN_FIELDS.each_with_object({}) do |field, result|
      next unless params.key?(field)

      result[field] = ActiveModel::Type::Boolean.new.cast(params[field])
    end
  end

  def assign_policy(field, value)
    return if value.nil? || value == public_send(field)

    @policy.public_send(:"#{field}=", value ? 'accept' : 'filter')
  end

  def assign_sounds(value)
    return if value.nil? || value == sound

    write_notifications_data('sounds', self.class.sound_types.index_with { value })
  end

  def assign_suppress(value)
    return if value.nil? || value == suppress_push_while_active

    write_notifications_data('suppressPushWhileActive', value)
  end

  def sound_on?(type)
    stored = notifications_data.dig('sounds', type)
    return stored unless stored.nil?

    SOUND_DEFAULT_OFF.exclude?(type)
  end

  def notifications_data
    data = @web_setting.data
    return {} unless data.is_a?(Hash) && data['notifications'].is_a?(Hash)

    data['notifications']
  end

  def write_notifications_data(key, value)
    data = @web_setting.data.is_a?(Hash) ? @web_setting.data.deep_dup : {}
    notifications = data['notifications'].is_a?(Hash) ? data['notifications'] : {}
    current = notifications[key]
    notifications[key] = current.is_a?(Hash) && value.is_a?(Hash) ? current.merge(value) : value
    notifications[REVISION_KEY] = notifications[REVISION_KEY].to_i + 1
    data['notifications'] = notifications
    @web_setting.data = data
  end

  class << self
    def protect_from_stale_client(stored, incoming)
      stored_notifications = stored.is_a?(Hash) ? stored['notifications'] : nil
      return incoming unless stored_notifications.is_a?(Hash) && incoming.is_a?(Hash)

      stored_revision = stored_notifications[REVISION_KEY].to_i
      incoming_notifications = incoming['notifications'].is_a?(Hash) ? incoming['notifications'] : {}
      return incoming if stored_revision <= incoming_notifications[REVISION_KEY].to_i

      incoming.merge('notifications' => incoming_notifications.merge(stored_notifications.slice(*MANAGED_KEYS, REVISION_KEY)))
    end
  end
end

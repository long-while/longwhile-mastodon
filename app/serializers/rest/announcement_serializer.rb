# frozen_string_literal: true

class REST::AnnouncementSerializer < ActiveModel::Serializer
  include FormattingHelper

  attributes :id, :content, :starts_at, :ends_at, :all_day,
             :published_at, :updated_at

  attribute :read, if: :current_user?

  attribute :status_id, if: :from_status?
  attribute :spoiler_text, if: :from_status?
  attribute :sensitive, if: :from_status?
  has_one :status_account, key: :account, serializer: REST::AccountSerializer, if: :from_status?

  has_many :mentions
  has_many :statuses, serializer: REST::StatusSerializer
  has_many :tags, serializer: REST::StatusSerializer::TagSerializer
  has_many :emojis, serializer: REST::CustomEmojiSerializer
  has_many :reactions, serializer: REST::ReactionSerializer

  def current_user?
    !current_user.nil?
  end

  def id
    object.id.to_s
  end

  def read
    object.announcement_mutes.exists?(account: current_user.account)
  end

  def content
    from_status? ? status_content_format(object.status) : linkify(object.text)
  end

  def from_status?
    object.from_status? && object.status.present?
  end

  def status_id
    object.status_id.to_s
  end

  def status_account
    object.status.account
  end

  def spoiler_text
    object.status.spoiler_text.to_s
  end

  def sensitive
    object.status.sensitive?
  end

  def reactions
    object.reactions(current_user&.account)
  end

  class AccountSerializer < ActiveModel::Serializer
    attributes :id, :username, :url, :acct

    def id
      object.id.to_s
    end

    def username
      object.anonymized? ? Account::ANONYMIZED_USERNAME : object.pretty_username
    end

    def url
      ActivityPub::TagManager.instance.url_for(object)
    end

    def acct
      object.anonymized? ? Account::ANONYMIZED_USERNAME : object.pretty_acct
    end
  end
end

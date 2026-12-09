# frozen_string_literal: true

class REST::Admin::DmRoomSerializer < ActiveModel::Serializer
  class LastStatusSerializer < ActiveModel::Serializer
    include FormattingHelper

    attributes :id, :created_at, :content, :spoiler_text, :media_attachments, :redacted

    has_one :account, serializer: REST::AccountSerializer

    def id
      object.id.to_s
    end

    def content
      redacted ? '' : status_content_format(object)
    end

    def spoiler_text
      redacted ? '' : object.spoiler_text
    end

    def media_attachments
      return [] if redacted

      object.ordered_media_attachments.map { |media| { id: media.id.to_s, type: media.type } }
    end

    def redacted
      !instance_options[:reveal_last_status]
    end
  end

  attributes :id, :unread_count, :root_status_id, :last_read_status_id,
             :is_group, :is_local, :title

  has_many :members, key: :accounts, serializer: REST::AccountSerializer
  has_one :last_status, serializer: LastStatusSerializer

  def id
    object.id.to_s
  end

  def root_status_id
    object.root_status_id&.to_s
  end

  def unread_count
    0
  end

  def last_read_status_id
    nil
  end

  def is_group # rubocop:disable Naming/PredicatePrefix
    object.group?
  end

  def is_local # rubocop:disable Naming/PredicatePrefix
    object.members.all?(&:local?)
  end
end

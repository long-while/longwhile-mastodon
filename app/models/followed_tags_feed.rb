# frozen_string_literal: true

class FollowedTagsFeed < TagFeed
  VISIBLE_VISIBILITIES = %w(private unlisted).freeze

  def initialize(account, options = {})
    super(nil, account, options.slice(:local, :remote, :only_media))
  end

  private

  def local_feed_setting
    'authenticated'
  end

  def remote_feed_setting
    'authenticated'
  end

  def tagged_with_any_scope
    Status.where(<<~SQL.squish)
      EXISTS (
        SELECT 1 FROM statuses_tags
        WHERE statuses_tags.status_id = statuses.id
          AND statuses_tags.tag_id IN (
            SELECT tag_follows.tag_id FROM tag_follows WHERE tag_follows.account_id = #{account&.id.to_i}
          )
      )
    SQL
  end

  def tagged_with_cursor_scope(_max_id, _since_id, _min_id)
    Status.all
  end

  def standard_public_scope(base_scope)
    visible_authors_scope(base_scope).where(visibility_sql).where(reblog_author_visible_sql)
  end

  def administrator_public_scope(base_scope)
    visible_authors_scope(base_scope).where(visibility_sql).where(<<~SQL.squish)
      NOT EXISTS (
        SELECT 1 FROM mentions
        WHERE mentions.status_id = statuses.id
          AND mentions.account_id = #{account.id.to_i}
          AND mentions.silent = FALSE
      )
    SQL
  end

  def visibility_sql
    values = VISIBLE_VISIBILITIES.map { |name| Status.visibilities.fetch(name) }.join(', ')
    "statuses.visibility IN (#{values})"
  end
end

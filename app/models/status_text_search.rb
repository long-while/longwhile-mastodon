# frozen_string_literal: true

class StatusTextSearch
  FILTERS = %w(all mentions direct mine).freeze
  SOURCES = %w(all bookmarks favourites).freeze

  MIN_QUERY_LENGTH = 2
  MAX_QUERY_LENGTH = 100

  MAX_BATCHES = 5
  BATCH_FACTOR = 2

  TOTAL_BUDGET_MS = 5_000
  MIN_BATCH_MS = 100

  DM_VISIBILITIES = [Status.visibilities.fetch('direct'), Status.visibilities.fetch('limited')].freeze
  FOLLOWERS_VISIBILITIES = [Status.visibilities.fetch('unlisted'), Status.visibilities.fetch('private')].freeze
  PUBLIC_VISIBILITY = Status.visibilities.fetch('public')

  class QueryTimeout < StandardError; end

  Result = Struct.new(:statuses, :next_max_id)

  BASE_SQL = <<~SQL.squish
    statuses.deleted_at IS NULL
    AND statuses.reblog_of_id IS NULL
    AND EXISTS (
      SELECT 1 FROM accounts search_authors
      WHERE search_authors.id = statuses.account_id
        AND search_authors.suspended_at IS NULL
        AND search_authors.anonymized_at IS NULL
        AND search_authors.requested_deletion_at IS NULL
    )
  SQL

  VISIBLE_SQL = <<~SQL.squish
    (
      statuses.account_id = :account_id
      OR (
        statuses.visibility IN (:dm_visibilities)
        AND EXISTS (SELECT 1 FROM mentions search_dm_mentions
                    WHERE search_dm_mentions.status_id = statuses.id AND search_dm_mentions.account_id = :account_id)
      )
      OR (
        statuses.visibility IN (:followers_visibilities)
        AND (
          EXISTS (SELECT 1 FROM accounts search_announcers
                  WHERE search_announcers.id = statuses.account_id
                    AND search_announcers.domain IS NULL
                    AND lower(search_announcers.username) = :announcement_username)
          OR (
            statuses.visibility IN (:followers_visibilities)
            AND EXISTS (SELECT 1 FROM announcements search_announcements
                        WHERE search_announcements.status_id = statuses.id AND search_announcements.published = TRUE)
          )
          OR EXISTS (SELECT 1 FROM follows search_follows
                     WHERE search_follows.account_id = :account_id AND search_follows.target_account_id = statuses.account_id)
          OR EXISTS (SELECT 1 FROM mentions search_mentions
                     WHERE search_mentions.status_id = statuses.id AND search_mentions.account_id = :account_id)
        )
      )
      OR statuses.visibility = :public_visibility
    )
  SQL

  EXCLUSIONS_SQL = <<~SQL.squish
    (
      statuses.account_id = :account_id
      OR (
        NOT EXISTS (SELECT 1 FROM blocks search_blocks
                    WHERE (search_blocks.account_id = :account_id AND search_blocks.target_account_id = statuses.account_id)
                       OR (search_blocks.account_id = statuses.account_id AND search_blocks.target_account_id = :account_id))
        AND NOT EXISTS (SELECT 1 FROM mutes search_mutes
                        WHERE search_mutes.account_id = :account_id AND search_mutes.target_account_id = statuses.account_id)
        AND NOT EXISTS (SELECT 1 FROM account_domain_blocks search_domain_blocks
                        JOIN accounts search_domain_authors ON search_domain_authors.id = statuses.account_id
                        WHERE search_domain_blocks.account_id = :account_id
                          AND search_domain_blocks.domain = search_domain_authors.domain)
      )
    )
  SQL

  DM_ROOM_EXCLUSIONS_SQL = <<~'SQL'.squish
    (
      NOT EXISTS (SELECT 1 FROM dm_hidden_statuses search_hidden
                  WHERE search_hidden.account_id = :account_id AND search_hidden.status_id = statuses.id)
      AND (
        statuses.spoiler_text = ''
        OR (statuses.spoiler_text NOT LIKE :title_event_pattern ESCAPE '\'
            AND statuses.spoiler_text NOT LIKE :member_event_pattern ESCAPE '\')
      )
    )
  SQL

  TEXT_MATCH_SQL = <<~'SQL'.squish
    (
      statuses.text ILIKE :pattern ESCAPE '\'
      OR (statuses.spoiler_text <> '' AND statuses.spoiler_text ILIKE :pattern ESCAPE '\')
    )
  SQL

  FILTER_SQL = {
    'mentions' => <<~SQL.squish,
      statuses.visibility NOT IN (:dm_visibilities)
      AND EXISTS (SELECT 1 FROM mentions search_filter_mentions
                  WHERE search_filter_mentions.status_id = statuses.id
                    AND search_filter_mentions.account_id = :account_id
                    AND search_filter_mentions.silent = FALSE)
    SQL
    'direct' => 'statuses.visibility IN (:dm_visibilities)',
    'mine' => 'statuses.account_id = :account_id',
  }.freeze

  SOURCE_SQL = {
    'bookmarks' => 'statuses.id IN (SELECT search_bookmarks.status_id FROM bookmarks search_bookmarks WHERE search_bookmarks.account_id = :account_id)',
    'favourites' => 'statuses.id IN (SELECT search_favourites.status_id FROM favourites search_favourites WHERE search_favourites.account_id = :account_id)',
  }.freeze

  attr_reader :account, :query, :filter, :source

  def initialize(account, query:, filter: 'all', source: 'all')
    @account = account
    @query   = query.to_s
    @filter  = filter
    @source  = source
  end

  def get(limit, max_id = nil)
    @deadline_ms = monotonic_ms + TOTAL_BUDGET_MS
    found  = []
    cursor = max_id
    batch_size = limit * BATCH_FACTOR

    MAX_BATCHES.times do |batch|
      candidates = candidates_in_time(batch_size, cursor, first: batch.zero?)
      break if candidates.nil?

      cursor, exhausted = accept_candidates(candidates, found, limit, batch_size)
      return Result.new(found, exhausted ? nil : cursor) if exhausted || found.size >= limit
    end

    Result.new(found, cursor)
  end

  private

  def accept_candidates(candidates, found, limit, batch_size)
    accepted = confirmed(candidates).index_by(&:id)
    cursor   = nil

    candidates.each do |candidate|
      cursor = candidate.id
      found << accepted[candidate.id] if accepted.key?(candidate.id)
      return [cursor, false] if found.size >= limit
    end

    [cursor, candidates.size < batch_size]
  end

  def confirmed(candidates)
    return [] if candidates.empty?

    permitted = Status.permitted_statuses_from_ids(candidates.map(&:id), account)
    hidden_ids = DmHiddenStatus.where(account_id: account.id, status_id: permitted.map(&:id)).pluck(:status_id).to_set

    permitted.select do |status|
      !hidden_ids.include?(status.id) &&
        !DmRoom.reserved_event_marker?(status.spoiler_text) &&
        ThreadHead::SocialStatusPolicy.new(account, status).show? &&
        text_matches?(status)
    end
  end

  def candidates_in_time(batch_size, cursor, first:)
    remaining = @deadline_ms - monotonic_ms
    return nil if !first && remaining < MIN_BATCH_MS

    candidates(batch_size, cursor, timeout_ms: remaining.clamp(MIN_BATCH_MS, TOTAL_BUDGET_MS))
  rescue QueryTimeout
    raise if first

    nil
  end

  def candidates(batch_size, cursor, timeout_ms: TOTAL_BUDGET_MS)
    scope = Status.unscoped.select(:id).reorder(id: :desc).limit(batch_size)
    scope = scope.where(statuses: { id: ...cursor }) if cursor.present?

    sql_conditions.each { |condition| scope = scope.where(condition) }

    with_statement_timeout(timeout_ms) { scope.to_a }
  end

  def sql_conditions
    conditions = [BASE_SQL, VISIBLE_SQL, EXCLUSIONS_SQL, DM_ROOM_EXCLUSIONS_SQL]
    conditions << TEXT_MATCH_SQL if query.present?
    conditions << FILTER_SQL.fetch(filter) if FILTER_SQL.key?(filter)
    conditions << SOURCE_SQL.fetch(source) if SOURCE_SQL.key?(source)

    conditions.map { |condition| Status.sanitize_sql_array([condition, bind_values]) }
  end

  def bind_values
    @bind_values ||= {
      account_id: account.id,
      pattern: "%#{Status.sanitize_sql_like(query)}%",
      dm_visibilities: DM_VISIBILITIES,
      followers_visibilities: FOLLOWERS_VISIBILITIES,
      public_visibility: PUBLIC_VISIBILITY,
      announcement_username: PublicFeed::ANNOUNCEMENT_USERNAME.downcase,
      title_event_pattern: "#{Status.sanitize_sql_like(DmRoom::TITLE_EVENT_PREFIX)}%",
      member_event_pattern: "#{Status.sanitize_sql_like(DmRoom::MEMBER_EVENT_PREFIX)}%",
    }
  end

  def with_statement_timeout(timeout_ms, &block)
    Status.transaction do
      Status.connection.execute("SET LOCAL statement_timeout = #{timeout_ms.to_i}")
      yield
    end
  rescue ActiveRecord::QueryCanceled => e
    Rails.logger.warn("StatusTextSearch timed out: account=#{account.id} query_length=#{query.length} filter=#{filter} source=#{source} (#{e.class})")
    raise QueryTimeout
  end

  def monotonic_ms
    Process.clock_gettime(Process::CLOCK_MONOTONIC, :millisecond)
  end

  def text_matches?(status)
    return true if query.blank?

    needle = query.downcase
    status.spoiler_text.to_s.downcase.include?(needle) || TextFormatter.plain_text(status.text).downcase.include?(needle)
  end
end

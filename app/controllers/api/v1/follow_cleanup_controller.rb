# frozen_string_literal: true

class Api::V1::FollowCleanupController < Api::BaseController
  ACCOUNTS_LIMIT = 1_000
  ACCOUNT_IDS_LIMIT = 200

  before_action -> { doorkeeper_authorize! :read, :'read:follows' }, only: [:show]
  before_action -> { doorkeeper_authorize! :follow, :write, :'write:follows' }, only: [:create]
  before_action :require_user!

  def show
    filter = requested_filter
    cleanup = FollowCleanup.new(current_account)
    counts = cleanup.counts
    accounts = cleanup.accounts(filter, limit: ACCOUNTS_LIMIT)

    render json: {
      filter: filter,
      counts: counts,
      truncated: counts[filter] > accounts.size,
      accounts: serialized_accounts(accounts),
    }
  end

  def create
    operation = requested_operation
    result = FollowCleanupService.new.call(current_account, operation, requested_account_ids)

    render json: {
      operation: operation,
      succeeded: result.succeeded_ids.size,
      skipped: result.skipped_ids.size,
      failed: result.failed_ids.size,
      succeeded_ids: result.succeeded_ids.map(&:to_s),
      skipped_ids: result.skipped_ids.map(&:to_s),
      failed_ids: result.failed_ids.map(&:to_s),
      counts: FollowCleanup.new(current_account).counts,
    }
  end

  private

  def requested_filter
    filter = params[:filter].presence || 'mutual'
    raise Mastodon::ValidationError, I18n.t('follow_cleanup.errors.invalid_filter') unless FollowCleanup.filter?(filter)

    filter
  end

  def requested_operation
    operation = params[:operation]
    raise Mastodon::ValidationError, I18n.t('follow_cleanup.errors.invalid_operation') unless FollowCleanupService.operation?(operation)

    operation
  end

  def requested_account_ids
    ids = params[:account_ids]
    raise Mastodon::ValidationError, I18n.t('follow_cleanup.errors.invalid_account_ids') unless id_list?(ids)
    raise Mastodon::ValidationError, I18n.t('follow_cleanup.errors.too_many_accounts', limit: ACCOUNT_IDS_LIMIT) if ids.size > ACCOUNT_IDS_LIMIT

    ids.map(&:to_i).uniq
  end

  def id_list?(ids)
    ids.is_a?(Array) && ids.any? && ids.all? { |id| id.is_a?(Integer) || (id.is_a?(String) && id.match?(/\A\d{1,19}\z/)) }
  end

  def serialized_accounts(accounts)
    current_account.preload_relations!(accounts.map(&:id), skip_blocking_and_muting: true)

    ActiveModelSerializers::SerializableResource.new(
      accounts,
      each_serializer: REST::AccountSerializer,
      scope: current_user,
      scope_name: :current_user
    ).as_json
  end
end

# frozen_string_literal: true

class Api::V1::Statuses::SearchesController < Api::BaseController
  MAX_LIMIT = 40
  MAX_STATUS_ID = (2**63) - 1

  before_action -> { doorkeeper_authorize! :read, :'read:statuses' }
  before_action :require_user!
  before_action :validate_params!
  after_action :insert_pagination_headers

  def index
    @result   = StatusTextSearch.new(current_account, query: query, filter: filter, source: source).get(limit, max_id)
    @statuses = preload_collection(@result.statuses, Status)

    render json: @statuses,
           each_serializer: REST::StatusSerializer,
           relationships: StatusRelationshipsPresenter.new(@statuses, current_account.id)
  rescue StatusTextSearch::QueryTimeout
    render json: { error: I18n.t('statuses.text_search.errors.timeout') }, status: 503
  end

  private

  def validate_params!
    raise Mastodon::ValidationError, I18n.t('statuses.text_search.errors.invalid_filter') unless StatusTextSearch::FILTERS.include?(filter)
    raise Mastodon::ValidationError, I18n.t('statuses.text_search.errors.invalid_source') unless StatusTextSearch::SOURCES.include?(source)
    raise Mastodon::ValidationError, I18n.t('statuses.text_search.errors.too_long', count: StatusTextSearch::MAX_QUERY_LENGTH) if query.length > StatusTextSearch::MAX_QUERY_LENGTH

    return if query.empty? && source != 'all'
    raise Mastodon::ValidationError, I18n.t('statuses.text_search.errors.too_short', count: StatusTextSearch::MIN_QUERY_LENGTH) if query.length < StatusTextSearch::MIN_QUERY_LENGTH
  end

  def query
    @query ||= params[:q].is_a?(String) ? params[:q].strip : ''
  end

  def filter
    @filter ||= string_param(:filter, 'all')
  end

  def source
    @source ||= string_param(:source, 'all')
  end

  def string_param(key, default)
    value = params[key]
    return default if value.blank?

    value.is_a?(String) ? value : ''
  end

  def limit
    limit_param(DEFAULT_STATUSES_LIMIT, MAX_LIMIT)
  end

  def max_id
    value = params[:max_id]
    [value.to_i, MAX_STATUS_ID].min if value.is_a?(String) && value.match?(/\A\d+\z/)
  end

  def insert_pagination_headers
    return if @result.nil? || @result.next_max_id.nil?

    set_pagination_headers(search_api_v1_statuses_url(pagination_params(max_id: @result.next_max_id).merge(search_params)))
  end

  def search_params
    { q: query.presence, filter: filter, source: source }.compact
  end
end

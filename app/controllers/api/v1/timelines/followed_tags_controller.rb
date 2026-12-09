# frozen_string_literal: true

class Api::V1::Timelines::FollowedTagsController < Api::V1::Timelines::BaseController
  before_action -> { doorkeeper_authorize! :read, :'read:statuses' }
  before_action :require_user!

  PERMITTED_PARAMS = %i(local limit only_media).freeze

  def show
    @statuses = load_statuses
    render json: @statuses, each_serializer: REST::StatusSerializer, relationships: StatusRelationshipsPresenter.new(@statuses, current_user.account_id)
  end

  private

  def load_statuses
    preload_collection(followed_tags_statuses, Status)
  end

  def followed_tags_statuses
    FollowedTagsFeed.new(
      current_account,
      local: truthy_param?(:local),
      only_media: truthy_param?(:only_media)
    ).get(
      limit_param(DEFAULT_STATUSES_LIMIT),
      params[:max_id],
      params[:since_id],
      params[:min_id]
    )
  end

  def next_path
    api_v1_timelines_followed_tags_url next_path_params
  end

  def prev_path
    api_v1_timelines_followed_tags_url prev_path_params
  end
end

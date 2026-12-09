# frozen_string_literal: true

class Api::V1::DmRoomCategoriesController < Api::BaseController
  include Api::DmRoomAccess

  rescue_from ActiveRecord::RecordInvalid do |e|
    render json: { error: e.record.errors.full_messages.first }, status: 422
  end

  before_action -> { doorkeeper_authorize! :read, :'read:statuses' }, only: [:index]
  before_action -> { doorkeeper_authorize! :write, :'write:conversations' }, except: [:index]
  before_action :require_user!
  before_action :set_category, only: [:update, :destroy]

  def index
    render json: current_account.dm_room_categories.ordered, each_serializer: REST::DmRoomCategorySerializer
  end

  def create
    render json: DmRoomCategory.create_for!(current_account, requested_name), serializer: REST::DmRoomCategorySerializer
  end

  def update
    @category.rename!(requested_name)

    render json: @category, serializer: REST::DmRoomCategorySerializer
  end

  def destroy
    @category.destroy!

    render_empty
  end

  private

  def set_category
    @category = current_account.dm_room_categories.find(params[:id])
  end

  def requested_name
    value = params[:name]
    value.is_a?(String) ? value : ''
  end
end

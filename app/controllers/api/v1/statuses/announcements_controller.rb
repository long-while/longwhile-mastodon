# frozen_string_literal: true

class Api::V1::Statuses::AnnouncementsController < Api::V1::Statuses::BaseController
  include AccountableConcern

  before_action -> { doorkeeper_authorize! :write, :'write:statuses' }
  before_action :require_user!
  before_action :authorize_announce!

  def create
    announcement = AnnounceStatusService.new.call(@status)
    log_action :create, announcement if announcement.previously_new_record?
    render_status
  end

  def destroy
    announcement = UnannounceStatusService.new.call(@status)
    log_action :destroy, announcement if announcement
    render_status
  end

  private

  def authorize_announce!
    authorize @status, :announce?
  end

  def render_status
    render json: @status, serializer: REST::StatusSerializer
  end
end

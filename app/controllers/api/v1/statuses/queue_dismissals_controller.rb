# frozen_string_literal: true

class Api::V1::Statuses::QueueDismissalsController < Api::V1::Statuses::BaseController
  before_action -> { doorkeeper_authorize! :write, :'write:notifications' }
  before_action :require_user!
  before_action :require_mention!

  def create
    MentionQueueDismissal.find_or_create_by!(account: current_account, status: @status)
    render json: { status_id: @status.id.to_s, queue_dismissed: true }
  rescue ActiveRecord::RecordNotUnique
    render json: { status_id: @status.id.to_s, queue_dismissed: true }
  end

  def destroy
    MentionQueueDismissal.where(account: current_account, status: @status).delete_all
    render json: { status_id: @status.id.to_s, queue_dismissed: false }
  end

  private

  def require_mention!
    return if @status.mentions.exists?(account: current_account)

    render json: { error: I18n.t('pending_mentions.errors.not_mentioned') }, status: 422
  end
end

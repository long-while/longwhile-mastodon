# frozen_string_literal: true

class Api::V1::AnnouncementsController < Api::BaseController
  before_action -> { doorkeeper_authorize! :write, :'write:accounts' }, only: :dismiss
  before_action :require_user!
  before_action :set_announcements, only: :index
  before_action :set_announcement, except: :index

  def index
    render json: @announcements, each_serializer: REST::AnnouncementSerializer
  end

  def dismiss
    AnnouncementMute.find_or_create_by!(account: current_account, announcement: @announcement)
    render_empty
  end

  private

  def set_announcements
    announcements = Announcement.published.chronological.includes(status: :account).to_a
    blocking_author_ids = authors_blocking_current_account(announcements)

    @announcements = announcements.reject do |announcement|
      announcement.from_status? && (announcement.status.nil? || announcement.status.account.unavailable? || blocking_author_ids.include?(announcement.status.account_id))
    end
  end

  def authors_blocking_current_account(announcements)
    author_ids = announcements.filter_map { |announcement| announcement.status&.account_id }.uniq
    return Set.new if author_ids.empty?

    Block.where(account_id: author_ids, target_account_id: current_account.id).pluck(:account_id).to_set
  end

  def set_announcement
    @announcement = Announcement.published.find(params[:id])
  end
end

# frozen_string_literal: true

class Api::V1::DmRoomsController < Api::BaseController
  include Api::DmRoomAccess
  include Api::DmRoomLastStatusFilter

  LIMIT = 20

  MAX_PARTICIPANTS = 20

  REPAIR_LIMIT = 10

  BATCH_CATEGORY_LIMIT = 100

  before_action -> { doorkeeper_authorize! :read, :'read:statuses' }, only: [:index, :show]
  before_action -> { doorkeeper_authorize! :write, :'write:conversations' }, only: [:create, :destroy, :read, :title, :category, :batch_category]
  before_action :require_user!
  before_action :set_room, only: [:show, :destroy, :read, :title, :category]

  after_action :insert_pagination_headers, only: :index

  def index
    repair_orphaned_rooms!
    @rooms = paginated_rooms
    hidden_ids = hidden_last_status_ids(@rooms)

    render json: rooms_with_visible_messages(@rooms),
           each_serializer: REST::DmRoomSerializer,
           current_account: current_account,
           hidden_status_ids: hidden_ids,
           unread_counts: DmRoom.unread_counts_for(@rooms, current_account),
           category_ids: DmRoom.category_ids_for(@rooms, current_account),
           relationships: StatusRelationshipsPresenter.new(@rooms.filter_map(&:last_status), current_account.id)
  end

  def show
    @room.heal_thread!

    render_room(@room)
  end

  def create
    account_ids = requested_account_ids

    raise Mastodon::ValidationError, I18n.t('dm_rooms.errors.no_recipients') if account_ids.empty?
    raise Mastodon::ValidationError, I18n.t('dm_rooms.errors.too_many_recipients', max: MAX_PARTICIPANTS - 1) if account_ids.size >= MAX_PARTICIPANTS

    raise Mastodon::ValidationError, I18n.t('dm_rooms.errors.unknown_recipients') if Account.where(id: account_ids).count != account_ids.size

    @room = DmRoom.find_or_create_for(account_ids + [current_account.id], creator: current_account)

    render_room(@room)
  end

  def read
    target_id = params[:status_id].presence
    raise Mastodon::ValidationError, I18n.t('dm_rooms.errors.unknown_status') if target_id.present? && !readable_status?(target_id)

    cursor   = DmRoomRead.create_or_find_by!(dm_room_id: @room.id, account_id: current_account.id)
    advanced = cursor.advance_to!(target_id || @room.last_status_id)

    mark_legacy_conversations_read!

    @room.broadcast_read!(current_account) if advanced

    render_room(@room.reload)
  end

  def title
    new_title = params[:title].to_s.strip

    raise Mastodon::ValidationError, I18n.t('dm_rooms.errors.title_too_long', max: DmRoom::TITLE_MAX_LENGTH) if new_title.length > DmRoom::TITLE_MAX_LENGTH

    @room.change_title!(current_account, new_title)

    render_room(@room.reload)
  end

  def category
    @membership.assign_category!(requested_category)

    render_room(@room)
  end

  def batch_category
    room_ids = requested_room_ids
    category = requested_category

    DmRoomMember.transaction do
      membership_ids = DmRoomMember.where(account_id: current_account.id, dm_room_id: room_ids).lock.pluck(:id)
      raise ActiveRecord::RecordNotFound if membership_ids.size != room_ids.size

      DmRoomMember.where(id: membership_ids).update_all(dm_room_category_id: category&.id, updated_at: Time.now.utc)
    end

    render json: { room_ids: room_ids.map(&:to_s), category_id: category&.id&.to_s }
  rescue ActiveRecord::InvalidForeignKey
    raise Mastodon::ValidationError, I18n.t('dm_room_categories.errors.unknown_category')
  end

  def destroy
    @membership.hide!

    legacy_conversations.destroy_all

    render_empty
  end

  private

  def render_room(room)
    render json: room,
           serializer: REST::DmRoomSerializer,
           current_account: current_account,
           hidden_status_ids: hidden_last_status_ids([room])
  end

  def rooms_with_visible_messages(rooms)
    excluded_ids = excluded_last_status_ids(rooms)
    return rooms if excluded_ids.empty?

    rooms.reject do |room|
      excluded_ids.include?(room.last_status_id) && !room.visible_statuses_for(current_account).exists?
    end
  end

  def set_room
    set_dm_room_membership!(params[:id])
  end

  def readable_status?(status_id)
    status_id.to_i == @room.last_status_id || @room.visible_statuses_for(current_account).exists?(id: status_id)
  end

  def requested_category
    value = params[:category_id]
    return nil if value.blank?

    category = current_account.dm_room_categories.find_by(id: value.to_s) if value.is_a?(String) || value.is_a?(Integer)
    raise Mastodon::ValidationError, I18n.t('dm_room_categories.errors.unknown_category') if category.nil?

    category
  end

  def requested_room_ids
    raw = params[:ids]
    raise Mastodon::ValidationError, I18n.t('dm_rooms.errors.no_rooms') unless raw.is_a?(Array) || raw.is_a?(String)

    values = Array(raw)
    raise Mastodon::ValidationError, I18n.t('dm_rooms.errors.no_rooms') unless values.all? { |value| value.is_a?(String) || value.is_a?(Integer) }

    ids = values.map(&:to_s).uniq
    raise Mastodon::ValidationError, I18n.t('dm_rooms.errors.no_rooms') if ids.empty? || !ids.all? { |id| id.match?(/\A[1-9][0-9]{0,17}\z/) }
    raise Mastodon::ValidationError, I18n.t('dm_rooms.errors.too_many_rooms', max: BATCH_CATEGORY_LIMIT) if ids.size > BATCH_CATEGORY_LIMIT

    ids.map(&:to_i)
  end

  def requested_account_ids
    ids = params[:account_ids]

    raise Mastodon::ValidationError, I18n.t('dm_rooms.errors.no_recipients') unless ids.nil? || ids.is_a?(Array) || ids.is_a?(String)

    Array(ids).map(&:to_i).uniq - [current_account.id, 0]
  end

  def paginated_rooms
    DmRoom
      .visible_to(current_account)
      .includes(:dm_room_reads, :dm_room_nicknames, members: [:account_stat, { user: :role }], last_status: Status::CACHEABLE_ASSOCIATIONS)
      .to_a_paginated_by_last_status_id(limit_param(LIMIT), params_slice(:max_id, :since_id, :min_id))
  end

  def legacy_conversations
    AccountConversation.where(account_id: current_account.id, conversation_id: @room.conversations.select(:id))
  end

  def mark_legacy_conversations_read!
    legacy_conversations.update_all(unread: false)
  end

  def repair_orphaned_rooms!
    DmRoom.visible_to(current_account)
          .where.missing(:last_status)
          .limit(REPAIR_LIMIT)
          .each(&:rewind_last_status!)
  end

  def next_path
    api_v1_dm_rooms_url pagination_params(max_id: @rooms.last.last_status_id) if records_continue?
  end

  def prev_path
    api_v1_dm_rooms_url pagination_params(min_id: @rooms.first.last_status_id) unless @rooms.empty?
  end

  def records_continue?
    @rooms.size == limit_param(LIMIT)
  end
end

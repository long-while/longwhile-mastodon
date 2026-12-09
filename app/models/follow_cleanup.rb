# frozen_string_literal: true

class FollowCleanup
  FILTERS = %w(mutual followers_only following_only).freeze

  def self.filter?(value)
    FILTERS.include?(value)
  end

  def initialize(account)
    @account = account
  end

  def counts
    FILTERS.index_with { |filter| follows_for(filter).count }
  end

  def accounts(filter, limit:)
    side = other_side(filter)

    follows_for(filter).order(id: :desc).limit(limit).preload(side => [:account_stat, :user]).map(&side)
  end

  def following_ids(ids)
    following.where(target_account_id: ids).pluck(:target_account_id)
  end

  def follower_ids(ids)
    followers.where(account_id: ids).pluck(:account_id)
  end

  private

  def following
    Follow.where(account_id: @account.id)
  end

  def followers
    Follow.where(target_account_id: @account.id)
  end

  def follows_for(filter)
    case filter
    when 'mutual'
      following.where(target_account_id: followers.select(:account_id))
    when 'following_only'
      following.where.not(target_account_id: followers.select(:account_id))
    when 'followers_only'
      followers.where.not(account_id: following.select(:target_account_id))
    else
      raise ArgumentError, "Unknown follow cleanup filter: #{filter.inspect}"
    end
  end

  def other_side(filter)
    filter == 'followers_only' ? :account : :target_account
  end
end

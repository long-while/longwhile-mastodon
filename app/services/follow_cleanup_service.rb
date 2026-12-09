# frozen_string_literal: true

class FollowCleanupService < BaseService
  OPERATIONS = %w(unfollow remove_follower sever).freeze

  Result = Struct.new(:succeeded_ids, :skipped_ids, :failed_ids, keyword_init: true)

  def self.operation?(value)
    OPERATIONS.include?(value)
  end

  def call(account, operation, account_ids)
    raise ArgumentError, "Unknown follow cleanup operation: #{operation.inspect}" unless self.class.operation?(operation)

    @account = account
    @operation = operation

    eligible = eligible_ids(account_ids)
    result = Result.new(succeeded_ids: [], skipped_ids: account_ids - eligible, failed_ids: [])

    Account.where(id: eligible).find_each { |target| apply(target, result) }
    result
  end

  private

  def eligible_ids(ids)
    cleanup = FollowCleanup.new(@account)

    case @operation
    when 'unfollow' then cleanup.following_ids(ids)
    when 'remove_follower' then cleanup.follower_ids(ids)
    when 'sever' then cleanup.following_ids(ids) | cleanup.follower_ids(ids)
    end
  end

  def apply(target, result)
    perform(target)
    result.succeeded_ids << target.id
  rescue => e
    Rails.logger.warn("FollowCleanupService: #{@operation} failed (account=#{@account.id} target=#{target.id}): #{e.class}: #{e.message}")
    result.failed_ids << target.id
  end

  def perform(target)
    case @operation
    when 'unfollow'
      UnfollowService.new.call(@account, target)
    when 'remove_follower'
      UnfollowService.new.call(target, @account)
    when 'sever'
      UnfollowService.new.call(@account, target)
      UnfollowService.new.call(target, @account)
    end
  end
end

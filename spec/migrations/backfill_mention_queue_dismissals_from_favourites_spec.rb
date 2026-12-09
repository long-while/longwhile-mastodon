# frozen_string_literal: true

require 'rails_helper'
require Rails.root.join('db', 'migrate', '20261201000500_backfill_mention_queue_dismissals_from_favourites.rb')

RSpec.describe BackfillMentionQueueDismissalsFromFavourites do
  subject(:migration) { described_class.new }

  let(:alice) { Fabricate(:account) }
  let(:bob) { Fabricate(:account) }

  def mention_of(account, author: bob)
    Fabricate(:status, account: author, visibility: :private).tap do |status|
      Fabricate(:mention, status: status, account: account)
    end
  end

  def run
    ActiveRecord::Migration.suppress_messages { migration.up }
  end

  it 'dismisses mentions I already favourited' do
    status = mention_of(alice)
    Fabricate(:favourite, account: alice, status: status)

    expect { run }.to change { MentionQueueDismissal.exists?(account: alice, status: status) }.from(false).to(true)
  end

  it 'leaves mentions I did not favourite in the queue' do
    mention_of(alice)

    expect { run }.to_not change(MentionQueueDismissal, :count)
  end

  it 'ignores favourites on posts that do not mention me' do
    Fabricate(:favourite, account: alice, status: Fabricate(:status, account: bob))

    expect { run }.to_not change(MentionQueueDismissal, :count)
  end

  it 'does not touch someone else favouriting a mention of me' do
    status = mention_of(alice)
    Fabricate(:favourite, account: Fabricate(:account), status: status)

    expect { run }.to_not change(MentionQueueDismissal, :count)
  end

  it 'can run twice and keeps existing dismissals' do
    status = mention_of(alice)
    Fabricate(:favourite, account: alice, status: status)
    MentionQueueDismissal.create!(account: alice, status: status)

    expect { 2.times { run } }.to_not change(MentionQueueDismissal, :count)
  end

  it 'keeps the dismissals on rollback' do
    status = mention_of(alice)
    Fabricate(:favourite, account: alice, status: status)
    run

    expect { ActiveRecord::Migration.suppress_messages { migration.down } }.to_not change(MentionQueueDismissal, :count)
  end
end

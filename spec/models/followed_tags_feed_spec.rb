# frozen_string_literal: true

require 'rails_helper'

RSpec.describe FollowedTagsFeed do
  let(:followed) { Fabricate(:account) }
  let(:stranger) { Fabricate(:account) }
  let(:tags)     { %w(cats dogs birds).map { |name| Fabricate(:tag, name: name) } }
  let(:visibilities) { %i(private unlisted direct) }

  def populate
    tags.each do |tag|
      visibilities.each do |visibility|
        [followed, stranger, viewer].each do |author|
          Fabricate(:status, account: author, visibility: visibility, tags: [tag])
        end
      end
    end
    Fabricate(:status, account: followed, visibility: :private, tags: tags.first(2))
    mentioning = Fabricate(:status, account: followed, visibility: :private, tags: [tags[0]])
    Fabricate(:mention, account: viewer, status: mentioning)
    Fabricate(:status, account: followed, visibility: :private, tags: [Fabricate(:tag, name: 'other')])
  end

  def upstream_ids(**options)
    TagFeed.new(tags[0], viewer, any: tags.drop(1).map(&:name), **options).get(100).map(&:id)
  end

  def followed_ids(**options)
    described_class.new(viewer, **options).get(100).map(&:id)
  end

  before do
    viewer.follow!(followed)
    tags.each { |tag| TagFollow.create!(account: viewer, tag: tag) }
    populate
  end

  shared_examples 'the same results as upstream any[]' do
    it 'returns exactly what TagFeed returns for the same tags, newest first' do
      expect(followed_ids).to eq upstream_ids
      expect(followed_ids).to_not be_empty
    end

    it 'pages the same way' do
      max_id = upstream_ids[2]

      expect(described_class.new(viewer).get(3, max_id).map(&:id)).to eq TagFeed.new(tags[0], viewer, any: tags.drop(1).map(&:name)).get(3, max_id).map(&:id)
    end
  end

  context 'with an ordinary viewer' do
    let(:viewer) { Fabricate(:account) }

    it_behaves_like 'the same results as upstream any[]'
  end

  context 'with a staff viewer who may read DMs' do
    let(:viewer) { Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:view_direct_messages])).account }

    it_behaves_like 'the same results as upstream any[]'
  end

  context 'without a viewer' do
    let(:viewer) { Fabricate(:account) }

    it 'returns nothing' do
      expect(described_class.new(nil).get(20)).to be_empty
    end
  end
end

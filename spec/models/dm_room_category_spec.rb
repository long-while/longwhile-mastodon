# frozen_string_literal: true

require 'rails_helper'

RSpec.describe DmRoomCategory do
  let(:account) { Fabricate(:account) }

  describe 'validations' do
    it 'requires a name of at most 20 characters', :aggregate_failures do
      expect(described_class.new(account: account, name: '')).to_not be_valid
      expect(described_class.new(account: account, name: 'a' * 21)).to_not be_valid
      expect(described_class.new(account: account, name: 'a' * 20)).to be_valid
    end

    it 'puts its messages on base so the API can show them as they are' do
      category = described_class.new(account: account, name: 'a' * 21)
      category.valid?

      expect(category.errors[:base]).to eq [I18n.t('dm_room_categories.errors.name_too_long', max: 20)]
    end

    it 'strips invisible characters at both ends' do
      expect(described_class.create!(account: account, name: '　 친구 ​').name).to eq '친구'
    end

    it 'refuses a name made only of invisible characters' do
      expect(described_class.new(account: account, name: '　 ​ ')).to_not be_valid
    end

    it 'refuses a second category with the same name, ignoring case', :aggregate_failures do
      Fabricate(:dm_room_category, account: account, name: 'Work')

      duplicate = described_class.new(account: account, name: 'work')

      expect(duplicate).to_not be_valid
      expect(duplicate.errors[:base]).to eq [I18n.t('dm_room_categories.errors.duplicate_name')]
    end

    it 'allows the same name for another account' do
      Fabricate(:dm_room_category, account: account, name: '친구')

      expect(described_class.new(account: Fabricate(:account), name: '친구')).to be_valid
    end

    it 'lets a category keep its own name when saved again' do
      category = Fabricate(:dm_room_category, account: account, name: '친구')

      expect(category).to be_valid
    end

    it 'allows at most 10 categories per account', :aggregate_failures do
      stub_const("#{described_class}::PER_ACCOUNT_LIMIT", 2)
      Fabricate.times(2, :dm_room_category, account: account)

      category = described_class.new(account: account, name: 'one more')

      expect(category).to_not be_valid
      expect(category.errors[:base]).to include(I18n.t('dm_room_categories.errors.limit', limit: 2))
    end
  end

  it 'places a new category last' do
    first = Fabricate(:dm_room_category, account: account)
    second = Fabricate(:dm_room_category, account: account)

    expect([first.position, second.position]).to eq [0, 1]
  end

  describe '.create_for!' do
    it 'creates the category for the account' do
      category = described_class.create_for!(account, '친구')

      expect(category).to have_attributes(account: account, name: '친구', position: 0)
    end

    it 'raises on an invalid name' do
      expect { described_class.create_for!(account, '') }.to raise_error(ActiveRecord::RecordInvalid)
    end
  end

  describe 'assigning a room' do
    let(:partner) { Fabricate(:account) }
    let(:room) { DmRoom.find_or_create_for([account.id, partner.id]) }

    it 'refuses to put someone else’s category on my membership' do
      membership = room.dm_room_members.find_by(account_id: account.id)
      foreign = Fabricate(:dm_room_category, account: partner)

      expect { membership.assign_category!(foreign) }.to raise_error(ActiveRecord::RecordInvalid)
    end

    it 'reports only the viewer’s own category', :aggregate_failures do
      category = Fabricate(:dm_room_category, account: account)
      room.dm_room_members.find_by(account_id: account.id).assign_category!(category)

      expect(room.category_id_for(account)).to eq category.id
      expect(room.category_id_for(partner)).to be_nil
      expect(DmRoom.category_ids_for([room], account)).to eq(room.id => category.id)
    end
  end

  describe 'deleting a category' do
    let(:partner) { Fabricate(:account) }
    let(:room) { DmRoom.find_or_create_for([account.id, partner.id]) }

    it 'returns its rooms to no category through the foreign key', :aggregate_failures do
      category = Fabricate(:dm_room_category, account: account)
      membership = room.dm_room_members.find_by(account_id: account.id)
      membership.assign_category!(category)

      described_class.where(id: category.id).delete_all

      expect(membership.reload.dm_room_category_id).to be_nil
      expect(room.dm_room_members.count).to eq 2
    end
  end
end

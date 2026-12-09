# frozen_string_literal: true

require 'rails_helper'

RSpec.describe TextFormatter, '.plain_text' do
  subject { described_class.plain_text(text) }

  context 'with emphasis and decoration tags' do
    let(:text) { '**굵게** *기울임* ~~~취소~~~ [u]밑줄[/u] [s]줄[/s] [color:f00]빨강[/color] [bg:0f0]배경[/bg]' }

    it 'drops the markers and keeps the words' do
      expect(subject).to eq '굵게 기울임 취소 밑줄 줄 빨강 배경'
    end
  end

  context 'with an alignment block between lines' do
    let(:text) { "앞 줄\n[center]가운데[/center]\n뒤 줄" }

    it 'puts the block on its own line' do
      expect(subject).to eq "앞 줄\n가운데\n뒤 줄"
    end
  end

  context 'with an alignment block glued to the surrounding words' do
    let(:text) { '앞[right]오른쪽[/right]뒤' }

    it 'still separates it by line breaks' do
      expect(subject).to eq "앞\n오른쪽\n뒤"
    end
  end

  context 'with an alignment block at the very start' do
    let(:text) { "[center]제목[/center]\n본문" }

    it 'does not add a leading line break' do
      expect(subject).to eq "제목\n본문"
    end
  end

  context 'with paragraphs' do
    let(:text) { "첫 문단\n\n둘째 문단" }

    it 'keeps the paragraph break' do
      expect(subject).to eq "첫 문단\n\n둘째 문단"
    end
  end

  context 'with links, mentions and hashtags' do
    let(:text) { '@alice 보세요 https://example.com/a/very/long/path/that/gets/shortened/in/html #태그' }

    it 'keeps their full text' do
      expect(subject).to eq '@alice 보세요 https://example.com/a/very/long/path/that/gets/shortened/in/html #태그'
    end
  end

  context 'with characters that look like HTML' do
    let(:text) { '<b>a</b> & "b"' }

    it 'returns them literally' do
      expect(subject).to eq '<b>a</b> & "b"'
    end
  end

  context 'with blank text' do
    let(:text) { '' }

    it { is_expected.to eq '' }
  end

  {
    '**굵게 안에 *기울임* 섞기**' => '굵게 안에 기울임 섞기',
    '*기울임 안에 **굵게** 섞기*' => '기울임 안에 굵게 섞기',
    '***굵고 기울임***' => '굵고 기울임',
    '**굵게** 와 *기울임* 이웃' => '굵게 와 기울임 이웃',
    '[color:f00]**굵게 *기울임* 섞기**[/color]' => '굵게 기울임 섞기',
    '**[u]굵게 *기울임*[/u]**' => '굵게 기울임',
    '[u]*기울임 **굵게** 끝*[/u]' => '기울임 굵게 끝',
    '**안녕 @alice 님 *반가워***' => '안녕 @alice 님 반가워',
    '**보기 https://example.com/ 끝**' => '보기 https://example.com/ 끝',
    '2*3*4' => '2*3*4',
    'a ** b' => 'a ** b',
    '*' => '*',
    '*_*' => '*_*',
    '*_* 그리고 **굵게** 2*3*4' => '*_* 그리고 굵게 2*3*4',
  }.each do |source, plain|
    context "with #{source}" do
      let(:text) { source }

      it 'gives the plain words' do
        expect(subject).to eq plain
      end
    end
  end
end

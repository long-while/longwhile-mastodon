# frozen_string_literal: true

require 'rails_helper'

RSpec.describe TextFormatter do
  describe '#to_s' do
    subject { described_class.new(text, preloaded_accounts: preloaded_accounts).to_s }

    let(:preloaded_accounts) { nil }

    context 'when given text containing plain text' do
      let(:text) { 'text' }

      it 'paragraphizes the text' do
        expect(subject).to eq '<p>text</p>'
      end
    end

    context 'when given text containing line feeds' do
      let(:text) { "line\nfeed" }

      it 'removes line feeds' do
        expect(subject).to_not include "\n"
      end
    end

    context 'when given text containing linkable mentions' do
      let(:preloaded_accounts) { [Fabricate(:account, username: 'alice')] }
      let(:text) { '@alice' }

      it 'creates a mention link' do
        expect(subject)
          .to include(<<~LINK.squish)
            <a href="https://#{Rails.configuration.x.local_domain}/@alice" class="u-url mention">@<span>alice</span></a>
          LINK
      end
    end

    context 'when given text containing unlinkable mentions' do
      let(:preloaded_accounts) { [] }
      let(:text) { '@alice' }

      it 'does not create a mention link' do
        expect(subject).to include '@alice'
      end
    end

    context 'when mentions are strict and no account is allowed' do
      subject { described_class.new(text, preloaded_accounts: [], strict_mentions: true).to_s }

      let(:text) { '@alice' }

      before { Fabricate(:user, account_attributes: { username: 'alice' }) }

      it 'does not link a known account nor look it up' do
        allow(EntityCache.instance).to receive(:mention)

        expect(subject).to eq '<p>@alice</p>'
        expect(EntityCache.instance).to_not have_received(:mention)
      end
    end

    context 'when given the reserved handle of anonymized accounts' do
      let(:preloaded_accounts) { [] }
      let(:text) { '@deleted 안녕 @Deleted@elsewhere.example' }

      it 'shows it as the anonymized display name, leaving remote handles alone' do
        expect(subject)
          .to include("@#{Account::ANONYMIZED_DISPLAY_NAME} 안녕")
          .and include('@Deleted@elsewhere.example')
          .and not_include('@deleted ')
      end
    end

    context 'when given a stand-alone medium URL' do
      let(:text) { 'https://hackernoon.com/the-power-to-build-communities-a-response-to-mark-zuckerberg-3f2cac9148a4' }

      it 'matches the full URL' do
        expect(subject).to include 'href="https://hackernoon.com/the-power-to-build-communities-a-response-to-mark-zuckerberg-3f2cac9148a4"'
      end
    end

    context 'when given a stand-alone Google URL' do
      let(:text) { 'http://google.com' }

      it 'matches the full URL' do
        expect(subject).to include 'href="http://google.com"'
      end
    end

    context 'when given a stand-alone URL with a newer TLD' do
      let(:text) { 'http://example.gay' }

      it 'matches the full URL' do
        expect(subject).to include 'href="http://example.gay"'
      end
    end

    context 'when given a stand-alone IDN URL' do
      let(:text) { 'https://nic.みんな/' }

      it 'matches the full URL' do
        expect(subject).to include 'href="https://nic.みんな/"'
      end

      it 'has display URL' do
        expect(subject).to include '<span class="">nic.みんな/</span>'
      end
    end

    context 'when given a URL with a trailing period' do
      let(:text) { 'http://www.mcmansionhell.com/post/156408871451/50-states-of-mcmansion-hell-scottsdale-arizona. ' }

      it 'matches the full URL but not the period' do
        expect(subject).to include 'href="http://www.mcmansionhell.com/post/156408871451/50-states-of-mcmansion-hell-scottsdale-arizona"'
      end
    end

    context 'when given a URL enclosed with parentheses' do
      let(:text) { '(http://google.com/)' }

      it 'matches the full URL but not the parentheses' do
        expect(subject).to include 'href="http://google.com/"'
      end
    end

    context 'when given a URL with a trailing exclamation point' do
      let(:text) { 'http://www.google.com!' }

      it 'matches the full URL but not the exclamation point' do
        expect(subject).to include 'href="http://www.google.com"'
      end
    end

    context 'when given a URL with a trailing single quote' do
      let(:text) { "http://www.google.com'" }

      it 'matches the full URL but not the single quote' do
        expect(subject).to include 'href="http://www.google.com"'
      end
    end

    context 'when given a URL with a trailing angle bracket' do
      let(:text) { 'http://www.google.com>' }

      it 'matches the full URL but not the angle bracket' do
        expect(subject).to include 'href="http://www.google.com"'
      end
    end

    context 'when given a URL with a query string' do
      context 'with escaped unicode character' do
        let(:text) { 'https://www.ruby-toolbox.com/search?utf8=%E2%9C%93&q=autolink' }

        it 'matches the full URL' do
          expect(subject).to include 'href="https://www.ruby-toolbox.com/search?utf8=%E2%9C%93&amp;q=autolink"'
        end
      end

      context 'with unicode character' do
        let(:text) { 'https://www.ruby-toolbox.com/search?utf8=✓&q=autolink' }

        it 'matches the full URL' do
          expect(subject).to include 'href="https://www.ruby-toolbox.com/search?utf8=✓&amp;q=autolink"'
        end
      end

      context 'with unicode character at the end' do
        let(:text) { 'https://www.ruby-toolbox.com/search?utf8=✓' }

        it 'matches the full URL' do
          expect(subject).to include 'href="https://www.ruby-toolbox.com/search?utf8=✓"'
        end
      end

      context 'with escaped and not escaped unicode characters' do
        let(:text) { 'https://www.ruby-toolbox.com/search?utf8=%E2%9C%93&utf81=✓&q=autolink' }

        it 'preserves escaped unicode characters' do
          expect(subject).to include 'href="https://www.ruby-toolbox.com/search?utf8=%E2%9C%93&amp;utf81=✓&amp;q=autolink"'
        end
      end
    end

    context 'when given a URL with parentheses in it' do
      let(:text) { 'https://en.wikipedia.org/wiki/Diaspora_(software)' }

      it 'matches the full URL' do
        expect(subject).to include 'href="https://en.wikipedia.org/wiki/Diaspora_(software)"'
      end
    end

    context 'when given a URL in quotation marks' do
      let(:text) { '"https://example.com/"' }

      it 'does not match the quotation marks' do
        expect(subject).to include 'href="https://example.com/"'
      end
    end

    context 'when given a URL in angle brackets' do
      let(:text) { '<https://example.com/>' }

      it 'does not match the angle brackets' do
        expect(subject).to include 'href="https://example.com/"'
      end
    end

    context 'when given a URL with Japanese path string' do
      let(:text) { 'https://ja.wikipedia.org/wiki/日本' }

      it 'matches the full URL' do
        expect(subject).to include 'href="https://ja.wikipedia.org/wiki/日本"'
      end
    end

    context 'when given a URL with Korean path string' do
      let(:text) { 'https://ko.wikipedia.org/wiki/대한민국' }

      it 'matches the full URL' do
        expect(subject).to include 'href="https://ko.wikipedia.org/wiki/대한민국"'
      end
    end

    context 'when given a URL with a full-width space' do
      let(:text) { 'https://example.com/　abc123' }

      it 'does not match the full-width space' do
        expect(subject).to include 'href="https://example.com/"'
      end
    end

    context 'when given a URL in Japanese quotation marks' do
      let(:text) { '「[https://example.org/」' }

      it 'does not match the quotation marks' do
        expect(subject).to include 'href="https://example.org/"'
      end
    end

    context 'when given a URL with Simplified Chinese path string' do
      let(:text) { 'https://baike.baidu.com/item/中华人民共和国' }

      it 'matches the full URL' do
        expect(subject).to include 'href="https://baike.baidu.com/item/中华人民共和国"'
      end
    end

    context 'when given a URL with Traditional Chinese path string' do
      let(:text) { 'https://zh.wikipedia.org/wiki/臺灣' }

      it 'matches the full URL' do
        expect(subject).to include 'href="https://zh.wikipedia.org/wiki/臺灣"'
      end
    end

    context 'when given a URL with trailing @ symbol' do
      let(:text) { 'https://gta.fandom.com/wiki/TW@ Content' }

      it 'matches the full URL' do
        expect(subject).to include 'href="https://gta.fandom.com/wiki/TW@"'
      end
    end

    context 'when given a URL containing unsafe code (XSS attack, visible part)' do
      let(:text) { 'http://example.com/b<del>b</del>' }

      it 'does not include the HTML in the URL' do
        expect(subject).to include '"http://example.com/b"'
      end

      it 'escapes the HTML' do
        expect(subject).to include '&lt;del&gt;b&lt;/del&gt;'
      end
    end

    context 'when given a URL containing unsafe code (XSS attack, invisible part)' do
      let(:text) { 'http://example.com/blahblahblahblah/a<script>alert("Hello")</script>' }

      it 'does not include the HTML in the URL' do
        expect(subject).to include '"http://example.com/blahblahblahblah/a"'
      end

      it 'escapes the HTML' do
        expect(subject).to include '&lt;script&gt;alert(&quot;Hello&quot;)&lt;/script&gt;'
      end
    end

    context 'when given text containing HTML code (script tag)' do
      let(:text) { '<script>alert("Hello")</script>' }

      it 'escapes the HTML' do
        expect(subject).to include '<p>&lt;script&gt;alert(&quot;Hello&quot;)&lt;/script&gt;</p>'
      end
    end

    context 'when given text containing HTML (XSS attack)' do
      let(:text) { %q{<img src="javascript:alert('XSS');">} }

      it 'escapes the HTML' do
        expect(subject).to include '<p>&lt;img src=&quot;javascript:alert(&#39;XSS&#39;);&quot;&gt;</p>'
      end
    end

    context 'when given an invalid URL' do
      let(:text) { 'http://www\.google\.com' }

      it 'outputs the raw URL' do
        expect(subject).to eq '<p>http://www\.google\.com</p>'
      end
    end

    context 'when given a lengthy URL' do
      let(:text) { 'lorem https://prepitaph.org/wip/web-dovespair/ ipsum' }

      it 'truncates the URL' do
        expect(subject).to include '<span class="invisible">https://</span>'
        expect(subject).to include '<span class="ellipsis">prepitaph.org/wip/web-dovespai</span>'
        expect(subject).to include '<span class="invisible">r/</span>'
      end
    end

    context 'when given a sufficiently short URL' do
      let(:text) { 'lorem https://prepitaph.org/wip/web-devspair/ ipsum' }

      it 'does not truncate the URL' do
        expect(subject).to include '<span class="invisible">https://</span>'
        expect(subject).to include '<span class="">prepitaph.org/wip/web-devspair/</span>'
        expect(subject).to include '<span class="invisible"></span>'
      end
    end

    context 'when given text containing a hashtag' do
      let(:text)  { '#hashtag' }

      it 'creates a hashtag link' do
        expect(subject).to include '/tags/hashtag" class="mention hashtag" rel="tag">#<span>hashtag</span></a>'
      end
    end

    context 'when given text containing a hashtag with Unicode chars' do
      let(:text)  { '#hashtagタグ' }

      it 'creates a hashtag link' do
        expect(subject).to include '/tags/hashtag%E3%82%BF%E3%82%B0" class="mention hashtag" rel="tag">#<span>hashtagタグ</span></a>'
      end
    end

    context 'when given text with a stand-alone xmpp: URI' do
      let(:text) { 'xmpp:user@instance.com' }

      it 'matches the full URI' do
        expect(subject).to include 'href="xmpp:user@instance.com"'
      end
    end

    context 'when given text with an xmpp: URI with a query-string' do
      let(:text) { 'please join xmpp:muc@instance.com?join right now' }

      it 'matches the full URI' do
        expect(subject).to include 'href="xmpp:muc@instance.com?join"'
      end
    end

    context 'when given text containing a magnet: URI' do
      let(:text) { 'wikipedia gives this example of a magnet uri: magnet:?xt=urn:btih:c12fe1c06bba254a9dc9f519b335aa7c1367a88a' }

      it 'matches the full URI' do
        expect(subject).to include 'href="magnet:?xt=urn:btih:c12fe1c06bba254a9dc9f519b335aa7c1367a88a"'
      end
    end

    context 'when given text with an underline tag' do
      let(:text) { '[u]밑줄[/u] 그대로' }

      it 'renders the underlined text' do
        expect(subject).to include '<u>밑줄</u> 그대로'
      end
    end

    context 'when an underline tag is combined with a color and emphasis' do
      let(:text) { '[color:cf5148][u]**빨간 굵은 밑줄**[/u][/color]' }

      it 'nests the tags in order' do
        expect(subject).to include '<span style="color: #cf5148;"><u><strong>빨간 굵은 밑줄</strong></u></span>'
      end
    end

    context 'when given a strike tag in the middle of a word' do
      let(:text) { '안녕[s]하세[/s]요' }

      it 'strikes the letters through' do
        expect(subject).to include '안녕<del>하세</del>요'
      end
    end

    context 'when given text with double underscores' do
      let(:text) { 'snake__case__name' }

      it 'does not underline it' do
        expect(subject).to_not include '<u>'
      end
    end

    context 'when an underline tag only covers one end of an emphasis' do
      let(:text) { '**a [u]b** c[/u]' }

      it 'does not produce crossed tags' do
        expect(subject).to_not include '<u>'
      end
    end

    context 'when a link is directly followed by an underline closing tag' do
      let(:text) { '[u]https://e.com/page[/u]' }

      it 'links only the address and closes the tag' do
        expect(subject).to match %r{<u><a href="https://e\.com/page"[^>]*>.*</a></u>}
        expect(subject).to_not include '[/u'
      end
    end

    context 'when a URL path contains a bracket that starts with u' do
      let(:text) { 'https://e.com/a[url]' }

      it 'does not cut the link there' do
        expect(subject).to include 'href="https://e.com/a[url'
      end
    end

    context 'when given text with a color tag' do
      let(:text) { '[color:ff0000]안녕[/color]하세요!' }

      it 'renders the colored text as a styled span' do
        expect(subject).to include '<span style="color: #ff0000;">안녕</span>'
      end
    end

    context 'when given text with a short hex color' do
      let(:text) { '[color:f00]빨강[/color]' }

      it 'renders the short hex color' do
        expect(subject).to include '<span style="color: #f00;">빨강</span>'
      end
    end

    context 'when given text with multiple color tags' do
      let(:text) { '[color:ff0000]빨강[/color] [color:0000ff]파랑[/color]' }

      it 'renders both colored spans' do
        expect(subject).to include '<span style="color: #ff0000;">빨강</span>'
        expect(subject).to include '<span style="color: #0000ff;">파랑</span>'
      end
    end

    context 'when given an invalid color value in a color tag' do
      let(:text) { '[color:red]텍스트[/color]' }

      it 'does not process the invalid tag' do
        expect(subject).to_not include '<span style='
      end
    end

    context 'when given a CSS injection attempt in color tag' do
      let(:text) { '[color:ff0000;background:url(evil)]텍스트[/color]' }

      it 'does not process the injection' do
        expect(subject).to_not include '<span'
        expect(subject).to_not match(/style="[^"]*background/)
      end
    end

    context 'when given text with a bg tag' do
      let(:text) { '[bg:000000]검은배경[/bg]' }

      it 'renders the background-colored span' do
        expect(subject).to include '<span style="background-color: #000000;">검은배경</span>'
      end
    end

    context 'when given text with nested bg and color tags' do
      let(:text) { '[bg:000000][color:ff0000]검은배경에 빨간글씨[/color][/bg]' }

      it 'renders both styled spans' do
        expect(subject).to include '<span style="background-color: #000000;"><span style="color: #ff0000;">검은배경에 빨간글씨</span></span>'
      end
    end

    context 'when given text with a short hex bg color' do
      let(:text) { '[bg:ff0]노란배경[/bg]' }

      it 'renders the short hex background color' do
        expect(subject).to include '<span style="background-color: #ff0;">노란배경</span>'
      end
    end

    context 'when given an invalid bg color value' do
      let(:text) { '[bg:yellow]텍스트[/bg]' }

      it 'does not process the invalid tag' do
        expect(subject).to_not include 'background-color'
      end
    end

    context 'when given a CSS injection attempt in bg tag' do
      let(:text) { '[bg:000;color:red]텍스트[/bg]' }

      it 'does not process the injection' do
        expect(subject).to_not include 'background-color'
      end
    end

    context 'when given a color tag alongside a real hashtag' do
      let(:text) { '[color:ff0000]빨강[/color] #hello' }

      it 'renders the color and the hashtag separately' do
        expect(subject).to include '<span style="color: #ff0000;">빨강</span>'
        expect(subject).to include 'hashtag'
      end
    end

    context 'when given text with a center alignment tag' do
      let(:text) { '[center]중앙에 들어가는 문장[/center]' }

      it 'renders a centered block span' do
        expect(subject).to include '<span style="display: block; text-align: center;">중앙에 들어가는 문장</span>'
      end
    end

    context 'when given text with a right alignment tag' do
      let(:text) { '[right]오른쪽 정렬[/right]' }

      it 'renders a right-aligned block span' do
        expect(subject).to include '<span style="display: block; text-align: right;">오른쪽 정렬</span>'
      end
    end

    context 'when given text with a left alignment tag' do
      let(:text) { '[left]좌측 정렬[/left]' }

      it 'renders a left-aligned block span' do
        expect(subject).to include '<span style="display: block; text-align: left;">좌측 정렬</span>'
      end
    end

    context 'when given text with consecutive alignment tags on separate lines' do
      let(:text) { "[center]중앙[/center]\n[right]오른쪽[/right]\n[left]좌측[/left]" }

      it 'renders all three alignment spans' do
        expect(subject).to include '<span style="display: block; text-align: center;">중앙</span>'
        expect(subject).to include '<span style="display: block; text-align: right;">오른쪽</span>'
        expect(subject).to include '<span style="display: block; text-align: left;">좌측</span>'
      end

      it 'does not insert a <br /> between consecutive alignment blocks' do
        expect(subject).to_not include '</span><br />'
      end
    end

    context 'when given text with a color tag nested inside a center tag' do
      let(:text) { '[center][color:ff0000]빨강[/color][/center]' }

      it 'renders the color span inside the center span' do
        expect(subject).to include '<span style="display: block; text-align: center;"><span style="color: #ff0000;">빨강</span></span>'
      end
    end

    context 'when given a center tag containing a hashtag' do
      let(:text) { '[center]#hello[/center]' }

      it 'renders both the alignment span and the hashtag link' do
        expect(subject).to include '<span style="display: block; text-align: center;">'
        expect(subject).to include 'class="mention hashtag"'
      end
    end

    context 'when given an unclosed alignment tag' do
      let(:text) { '[center]중앙' }

      it 'does not render an alignment span' do
        expect(subject).to_not include 'text-align'
      end

      it 'preserves the literal bracket text' do
        expect(subject).to include '[center]중앙'
      end
    end

    context 'when given an alignment tag with uppercase name' do
      let(:text) { '[Center]중앙[/Center]' }

      it 'does not render an alignment span' do
        expect(subject).to_not include 'text-align'
      end
    end

    context 'when a URL contains formatting characters' do
      let(:text) { 'see https://example.com/a*b*c and https://example.com/[color:f00]x[/color]' }

      it 'keeps the links intact' do
        expect(subject).to include 'href="https://example.com/a*b*c"'
        expect(subject).to include 'href="https://example.com/"'
        expect(subject).to include '<span style="color: #f00;">x</span>'
        expect(subject).to_not include '<em>'
      end
    end

    context 'when a link is directly followed by a closing tag' do
      let(:text) { '[color:f00]https://e.com/page[/color]' }

      it 'links only the address and closes the tag' do
        expect(subject).to match %r{\A<p><span style="color: #f00;"><a href="https://e\.com/page"[^>]*>.*</a></span></p>\z}
        expect(subject).to_not include '[/color'
      end
    end

    context 'when a link is followed by an alignment closing tag' do
      let(:text) { '[center]https://e.com/page[/center]' }

      it 'links only the address and closes the tag' do
        expect(subject).to match %r{<span style="display: block; text-align: center;"><a href="https://e\.com/page"[^>]*>.*</a></span>}
        expect(subject).to_not include '[/center'
      end
    end

    context 'when a URL path merely contains a bracket' do
      let(:text) { 'https://e.com/a[1]' }

      it 'does not cut the link at a non-formatting bracket' do
        expect(subject).to include('href="https://e.com/a')
        expect(subject).to_not include '<span style='
      end
    end

    context 'when a link is wrapped in a color tag' do
      let(:text) { '[color:ff0000]https://example.com/ [/color]' }

      it 'colors the whole link' do
        expect(subject).to match %r{<span style="color: #ff0000;"><a href="https://example.com/"[^>]*>.*</a> </span>}
      end
    end

    context 'when a mention is emphasized' do
      let(:preloaded_accounts) { [Fabricate(:account, username: 'alice')] }
      let(:text) { '**@alice**' }

      it 'keeps the mention link inside the emphasis' do
        expect(subject).to match %r{<strong><span class="h-card"[^>]*><a [^>]*class="u-url mention">@<span>alice</span></a></span></strong>}
      end
    end

    context 'when the text contains placeholder characters' do
      let(:text) { "a \uE0000\uE001 b https://example.com/" }

      it 'drops them instead of turning them into links' do
        expect(subject).to_not include "\uE000"
        expect(subject.scan('<a ').size).to eq 1
      end
    end

    context 'when given arithmetic with spaced asterisks' do
      let(:text) { '2 * 3 * 4 = 24' }

      it 'does not italicize it' do
        expect(subject).to_not include '<em>'
        expect(subject).to include '2 * 3 * 4'
      end
    end

    context 'when given bold, italic and bold italic text' do
      let(:text) { '***둘 다*** **굵게** *기울임*' }

      it 'renders each of them' do
        expect(subject).to include '<strong><em>둘 다</em></strong>'
        expect(subject).to include '<strong>굵게</strong>'
        expect(subject).to include '<em>기울임</em>'
      end
    end

    context 'when an emphasis closes right before a Korean particle' do
      let(:text) { '*강조*를 했다' }

      it 'still renders the emphasis' do
        expect(subject).to include '<em>강조</em>를'
      end
    end

    context 'when Korean text stretches a word with tildes' do
      let(:text) { '안녕~~~ 반가워~~~' }

      it 'does not strike it through' do
        expect(subject).to eq '<p>안녕~~~ 반가워~~~</p>'
      end
    end

    context 'when a tilde run follows a Korean word without a space' do
      let(:text) { '좋아~~~취소~~~' }

      it 'does not strike it through' do
        expect(subject).to eq '<p>좋아~~~취소~~~</p>'
      end
    end

    context 'when given a strikethrough' do
      let(:text) { '~~~취소~~~를 했다' }

      it 'renders it' do
        expect(subject).to include '<del>취소</del>를'
      end
    end

    context 'when a strikethrough sits inside an emphasis' do
      let(:text) { '**~~~취소~~~**' }

      it 'renders both' do
        expect(subject).to eq '<p><strong><del>취소</del></strong></p>'
      end
    end

    context 'when a strikethrough sits inside a color tag' do
      let(:text) { '[color:f00]~~~취소~~~[/color]' }

      it 'renders both' do
        expect(subject).to eq '<p><span style="color: #f00;"><del>취소</del></span></p>'
      end
    end

    context 'when a strikethrough follows a space' do
      let(:text) { '그건 ~~~취소~~~' }

      it 'renders it' do
        expect(subject).to eq '<p>그건 <del>취소</del></p>'
      end
    end

    context 'when given a hex color with an alpha channel' do
      let(:text) { '[color:ff000000]숨김[/color] [bg:0000]숨김[/bg]' }

      it 'does not process it' do
        expect(subject).to eq '<p>[color:ff000000]숨김[/color] [bg:0000]숨김[/bg]</p>'
      end
    end

    context 'when given text wrapped in hair spaces' do
      let(:text) { "\u200A파랑\u200A" }

      it 'leaves it as plain text' do
        expect(subject).to eq "<p>\u200A파랑\u200A</p>"
      end
    end

    context 'when a bracket tag would close inside an emphasis' do
      let(:text) { '**a [color:f00]b** c[/color]' }

      it 'leaves the bracket tag as text instead of overlapping the tags' do
        expect(subject).to include '<strong>a [color:f00]b</strong> c[/color]'
      end
    end

    context 'when an emphasis wraps a whole color tag' do
      let(:text) { '**[color:f00]빨강[/color]**' }

      it 'nests them' do
        expect(subject).to include '<strong><span style="color: #f00;">빨강</span></strong>'
      end
    end

    context 'when a color tag wraps an emphasis' do
      let(:text) { '[color:f00]**빨강**[/color]' }

      it 'nests them' do
        expect(subject).to include '<span style="color: #f00;"><strong>빨강</strong></span>'
      end
    end

    {
      '**굵게 안에 *기울임* 섞기**' => '<p><strong>굵게 안에 <em>기울임</em> 섞기</strong></p>',
      '*기울임 안에 **굵게** 섞기*' => '<p><em>기울임 안에 <strong>굵게</strong> 섞기</em></p>',
      '***굵고 기울임***' => '<p><strong><em>굵고 기울임</em></strong></p>',
      '**굵게** 와 *기울임* 이웃' => '<p><strong>굵게</strong> 와 <em>기울임</em> 이웃</p>',
      '[color:f00]**굵게 *기울임* 섞기**[/color]' => '<p><span style="color: #f00;"><strong>굵게 <em>기울임</em> 섞기</strong></span></p>',
      '**[color:f00]굵게 *기울임*[/color]**' => '<p><strong><span style="color: #f00;">굵게 <em>기울임</em></span></strong></p>',
      '[u]*기울임 **굵게** 끝*[/u]' => '<p><u><em>기울임 <strong>굵게</strong> 끝</em></u></p>',
      '**[u]굵게 *기울임*[/u]**' => '<p><strong><u>굵게 <em>기울임</em></u></strong></p>',
      '**굵게 *기울임***' => '<p><strong>굵게 <em>기울임</em></strong></p>',
      '***기울임* 굵게**' => '<p><strong><em>기울임</em> 굵게</strong></p>',
      '**굵게 *기울임*를 섞기**' => '<p><strong>굵게 <em>기울임</em>를 섞기</strong></p>',
    }.each do |source, html|
      context "when given #{source}" do
        let(:text) { source }

        it 'nests the emphasis' do
          expect(subject).to eq html
        end
      end
    end

    [
      '2*3*4',
      '2**3**4',
      'a ** b',
      '*',
      '**',
      '*_*',
      '*^^* 와 *_*',
      '**굵게* 기울임',
    ].each do |source|
      context "when given the stray asterisks #{source}" do
        let(:text) { source }

        it 'leaves them literal' do
          expect(subject).to eq "<p>#{source}</p>"
        end
      end
    end

    context 'when stray asterisks sit next to a real emphasis' do
      let(:text) { '*_* 그리고 **굵게** 2*3*4' }

      it 'renders only the real one' do
        expect(subject).to eq '<p>*_* 그리고 <strong>굵게</strong> 2*3*4</p>'
      end
    end

    context 'when a bold spans a mention' do
      let(:preloaded_accounts) { [Fabricate(:account, username: 'alice')] }
      let(:text) { '**안녕 @alice 님 *반가워***' }

      it 'keeps the mention inside the emphasis' do
        expect(subject).to match %r{<strong>안녕 <span class="h-card"[^>]*><a [^>]*class="u-url mention">@<span>alice</span></a></span> 님 <em>반가워</em></strong>}
      end
    end

    context 'when a bold spans a link' do
      let(:text) { '**보기 https://example.com/ 끝**' }

      it 'keeps the link inside the emphasis' do
        expect(subject).to match %r{\A<p><strong>보기 <a href="https://example.com/"[^>]*>.*</a> 끝</strong></p>\z}
      end
    end

    context 'when given the attribution keyword' do
      let(:text) { '한참 커미션 https://example.com/한참 커미션' }

      it 'links the keyword in the text but not inside an existing link' do
        expect(subject.scan('href="https://kre.pe/QTRx"').size).to eq 1
      end
    end
  end
end

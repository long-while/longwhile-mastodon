# frozen_string_literal: true

class TextFormatter
  include ActionView::Helpers::TextHelper
  include ERB::Util
  include RoutingHelper

  URL_PREFIX_REGEX = %r{\A(https?://(www\.)?|xmpp:)}

  DEFAULT_REL = %w(nofollow noopener).freeze

  DEFAULT_OPTIONS = {
    multiline: true,
  }.freeze

  AUTO_LINK_KEYWORDS = {
    '한참 커미션' => 'https://kre.pe/QTRx',
  }.freeze

  PLACEHOLDER_OPEN  = "\uE000"
  PLACEHOLDER_CLOSE = "\uE001"
  PLACEHOLDER_REGEX = /\uE000(\d+)\uE001/

  EMPHASIS_NEST = '(?<nest><em>(?:[^*\n<>]|\g<nest>)*</em>|<strong>(?:[^*\n<>]|\g<nest>)*</strong>)'
  EMPHASIS_BODY = "(?<body>(?:[^*\\n<>]|#{EMPHASIS_NEST})+?)".freeze
  EMPHASIS_OPEN_GUARD = '(?<![0-9A-Za-z*])'
  EMPHASIS_CLOSE_GUARD = '(?![0-9A-Za-z*])'
  ITALIC_OPEN_GUARD = '(?:(?<![0-9A-Za-z*])|(?<=\A\*\*|[^0-9A-Za-z*]\*\*))'
  ITALIC_CLOSE_GUARD = '(?:(?![0-9A-Za-z*])|(?=\*\*(?![0-9A-Za-z*])))'
  EMPHASIS_HAS_WORD = '(?=\S)(?=[^*\n]*[\p{L}\p{N}])'
  EMPHASIS_PASSES = 4

  STAR_EMPHASIS_RULES = [
    ['\*\*\*', '<strong><em>\k<body></em></strong>', EMPHASIS_OPEN_GUARD, EMPHASIS_CLOSE_GUARD],
    ['\*\*', '<strong>\k<body></strong>', EMPHASIS_OPEN_GUARD, EMPHASIS_CLOSE_GUARD],
    ['\*', '<em>\k<body></em>', ITALIC_OPEN_GUARD, ITALIC_CLOSE_GUARD],
  ].map do |mark, replacement, open_guard, close_guard|
    pattern = Regexp.new("#{open_guard}#{mark}#{EMPHASIS_HAS_WORD}#{EMPHASIS_BODY}(?<=\\S)#{mark}#{close_guard}")
    [pattern, replacement].freeze
  end.freeze

  EMPHASIS_RULES = [
    [/(?<![^\s>\]])~~~(?=\S)([^~\n<>]+?)(?<=\S)~~~/, '<del>\1</del>'],
  ].freeze

  HEX_COLOR = '(\h{3}|\h{6})'

  BRACKET_TAG = '\[(?:\/?(?:color|bg)|color:|bg:|\/?(?:center|right|left)|\/?[us]\])'
  INNER_TEXT  = "((?:(?!#{BRACKET_TAG}).)*?)".freeze
  BRACKET_RULES = [
    [%r{\[color:#{HEX_COLOR}\]#{INNER_TEXT}\[/color\]}, ->(m) { %(<span style="color: ##{m[1]};">#{m[2]}</span>) }],
    [%r{\[bg:#{HEX_COLOR}\]#{INNER_TEXT}\[/bg\]}, ->(m) { %(<span style="background-color: ##{m[1]};">#{m[2]}</span>) }],
    [%r{\[u\]#{INNER_TEXT}\[/u\]}, ->(m) { %(<u>#{m[1]}</u>) }],
    [%r{\[s\]#{INNER_TEXT}\[/s\]}, ->(m) { %(<del>#{m[1]}</del>) }],
    [%r{\[center\]#{INNER_TEXT}\[/center\]\n?}, ->(m) { %(<span style="display: block; text-align: center;">#{m[1]}</span>) }],
    [%r{\[right\]#{INNER_TEXT}\[/right\]\n?}, ->(m) { %(<span style="display: block; text-align: right;">#{m[1]}</span>) }],
    [%r{\[left\]#{INNER_TEXT}\[/left\]\n?}, ->(m) { %(<span style="display: block; text-align: left;">#{m[1]}</span>) }],
  ].freeze
  BRACKET_PASSES = 10

  URL_FORMAT_TAG_REGEX = %r{\[/?(?:(?:color|bg|center|right|left)(?=[\]:]|\z)|[us](?=\]|\z))}

  FORMAT_TAG_REGEX = %r{<(/?)(strong|em|del|span|u)\b[^>]*>}

  PLAIN_TEXT_BLOCK_XPATH    = './/span[contains(@style, "display: block")]'
  PLAIN_TEXT_BLOCK_MARK     = [0xE002].pack('U').freeze
  PLAIN_TEXT_BLOCK_MARK_RUN = /(\A|\n)?[ \t]*#{PLAIN_TEXT_BLOCK_MARK}+[ \t]*(\n|\z)?/

  attr_reader :text, :options

  def initialize(text, options = {})
    @text    = text
    @options = DEFAULT_OPTIONS.merge(options)
  end

  def entities
    @entities ||= Extractor.extract_entities_with_indices(text, extract_url_without_protocol: false)
      .filter_map { |entity| entity[:url] ? trim_url_entity(entity) : entity }
  end

  def to_s
    return add_quote_fallback('').html_safe if text.blank? # rubocop:disable Rails/OutputSafety

    placeholders = []
    html = rewrite do |entity|
      placeholders << render_entity(entity)
      "#{PLACEHOLDER_OPEN}#{placeholders.size - 1}#{PLACEHOLDER_CLOSE}"
    end

    html = apply_simple_markdown(html)
    html = apply_auto_link_keywords(html)
    html = html.gsub(PLACEHOLDER_REGEX) { placeholders[Regexp.last_match(1).to_i] }

    html = simple_format(html, {}, sanitize: false).delete("\n") if multiline?
    html = add_quote_fallback(html) if options[:quoted_status].present?

    html.html_safe # rubocop:disable Rails/OutputSafety
  end

  class << self
    include ERB::Util
    include ActionView::Helpers::TagHelper

    def plain_text(text, options = {})
      return '' if text.blank?

      html_to_plain_text(new(text, options.merge(multiline: true, strict_mentions: true)).to_s)
    end

    def html_to_plain_text(html)
      fragment = Nokogiri::HTML5.fragment(html)
      fragment.xpath(PLAIN_TEXT_BLOCK_XPATH).each do |block|
        block.add_previous_sibling(PLAIN_TEXT_BLOCK_MARK)
        block.add_next_sibling(PLAIN_TEXT_BLOCK_MARK)
      end
      fragment.css('br').each { |br| br.replace("\n") }
      fragment.css('p').each { |paragraph| paragraph.add_next_sibling("\n\n") }

      text = fragment.text.gsub(PLAIN_TEXT_BLOCK_MARK_RUN) { Regexp.last_match(1) || Regexp.last_match(2) ? "#{Regexp.last_match(1)}#{Regexp.last_match(2)}" : "\n" }
      text.gsub(/\n{3,}/, "\n\n").strip
    rescue ArgumentError
      ''
    end

    def shortened_link(url, rel_me: false)
      url = Addressable::URI.parse(url).to_s
      rel = rel_me ? (DEFAULT_REL + %w(me)) : DEFAULT_REL

      prefix      = url.match(URL_PREFIX_REGEX).to_s
      display_url = url[prefix.length, 30]
      suffix      = url[(prefix.length + 30)..]
      cutoff      = url[prefix.length..].length > 30

      if suffix && suffix.length == 1 # revert truncation to account for ellipsis
        display_url += suffix
        suffix = nil
        cutoff = false
      end

      tag.a href: url, target: '_blank', rel: rel.join(' '), translate: 'no' do
        tag.span(prefix, class: 'invisible') +
          tag.span(display_url, class: (cutoff ? 'ellipsis' : '')) +
          tag.span(suffix, class: 'invisible')
      end
    rescue Addressable::URI::InvalidURIError, IDN::Idna::IdnaError
      h(url)
    end

    def link_to_mention(account, with_domain: false)
      url = ActivityPub::TagManager.instance.url_for(account)
      display_username = if account.anonymized?
                           Account::ANONYMIZED_DISPLAY_NAME
                         else
                           with_domain ? account.pretty_acct : account.username
                         end

      <<~HTML.squish
        <span class="h-card" translate="no"><a href="#{h(url)}" class="u-url mention">@<span>#{h(display_username)}</span></a></span>
      HTML
    end
  end

  private

  def apply_simple_markdown(html)
    html = apply_star_emphasis(html)
    html = EMPHASIS_RULES.reduce(html) { |result, (pattern, replacement)| result.gsub(pattern, replacement) }
    apply_bracket_tags(html)
  end

  def apply_star_emphasis(html)
    EMPHASIS_PASSES.times do
      before = html
      html = STAR_EMPHASIS_RULES.reduce(html) { |result, (pattern, replacement)| result.gsub(pattern, replacement) }
      break if html == before
    end

    html
  end

  def apply_bracket_tags(html)
    BRACKET_PASSES.times do
      changed = false

      BRACKET_RULES.each do |pattern, render|
        html = html.gsub(pattern) do |source|
          match = Regexp.last_match
          next source unless balanced_format_tags?(match[-1])

          changed = true
          render.call(match)
        end
      end

      break unless changed
    end

    html
  end

  def balanced_format_tags?(fragment)
    stack = []

    fragment.scan(FORMAT_TAG_REGEX) do |closing, name|
      if closing.empty?
        stack << name
      else
        return false unless stack.pop == name
      end
    end

    stack.empty?
  end

  def trim_url_entity(entity)
    cut = entity[:url].index(URL_FORMAT_TAG_REGEX)
    return entity if cut.nil?

    url = entity[:url][0...cut]
    return if url.sub(URL_PREFIX_REGEX, '').empty?

    entity.merge(url: url, indices: [entity[:indices].first, entity[:indices].first + cut])
  end

  def render_entity(entity)
    if entity[:url]
      link_to_url(entity)
    elsif entity[:hashtag]
      link_to_hashtag(entity)
    elsif entity[:screen_name]
      link_to_mention(entity)
    end
  end

  def apply_auto_link_keywords(html)
    return html if html.blank?

    parts = html.split(/(<a\b[^>]*>.*?<\/a>)/m)
    parts.each_with_index do |part, i|
      next if part.start_with?('<a')

      AUTO_LINK_KEYWORDS.each do |keyword, url|
        next unless part.include?(keyword)

        part = part.gsub(keyword, auto_link_html(keyword, url))
      end

      parts[i] = part
    end

    parts.join
  end

  def auto_link_html(keyword, url)
    %(<a href="#{h(url)}" target="_blank" rel="#{DEFAULT_REL.join(' ')}" style="color: var(--color-brand-longwhile-links); text-decoration: underline;">#{h(keyword)}</a>)
  end

  def rewrite
    entities.sort_by! do |entity|
      entity[:indices].first
    end

    result = +''

    last_index = entities.reduce(0) do |index, entity|
      indices = entity[:indices]
      result << plain_segment(text[index...indices.first])
      result << yield(entity)
      indices.last
    end

    result << plain_segment(text[last_index..])

    result
  end

  def plain_segment(segment)
    h(segment).delete("#{PLACEHOLDER_OPEN}#{PLACEHOLDER_CLOSE}")
  end

  def link_to_url(entity)
    TextFormatter.shortened_link(entity[:url], rel_me: with_rel_me?)
  end

  def link_to_hashtag(entity)
    hashtag = entity[:hashtag]
    url     = tag_url(hashtag)

    <<~HTML.squish
      <a href="#{h(url)}" class="mention hashtag" rel="tag">#<span>#{h(hashtag)}</span></a>
    HTML
  end

  def link_to_mention(entity)
    username, domain = entity[:screen_name].split('@')
    domain           = nil if local_domain?(domain)
    account          = nil

    if preloaded_accounts?
      same_username_hits = 0

      Array(preloaded_accounts).each do |other_account|
        same_username = other_account.username.casecmp(username).zero?
        same_domain   = other_account.domain.nil? ? domain.nil? : other_account.domain.casecmp(domain)&.zero?

        if same_username && !same_domain
          same_username_hits += 1
        elsif same_username && same_domain
          account = other_account
        end
      end
    else
      account = entity_cache.mention(username, domain)
    end

    return "@#{h(Account::ANONYMIZED_DISPLAY_NAME)}" if account.nil? && anonymized_handle?(username, domain)
    return "@#{h(entity[:screen_name])}" if account.nil?

    TextFormatter.link_to_mention(account, with_domain: same_username_hits&.positive? || with_domains?)
  end

  def anonymized_handle?(username, domain)
    domain.nil? && username.casecmp?(Account::ANONYMIZED_USERNAME)
  end

  def entity_cache
    @entity_cache ||= EntityCache.instance
  end

  def tag_manager
    @tag_manager ||= TagManager.instance
  end

  delegate :local_domain?, to: :tag_manager

  def multiline?
    options[:multiline]
  end

  def with_domains?
    options[:with_domains]
  end

  def with_rel_me?
    options[:with_rel_me]
  end

  def preloaded_accounts
    options[:preloaded_accounts]
  end

  def preloaded_accounts?
    strict_mentions? || preloaded_accounts.present?
  end

  def strict_mentions?
    options[:strict_mentions]
  end

  def add_quote_fallback(html)
    return html if options[:quoted_status].nil?

    url = ActivityPub::TagManager.instance.url_for(options[:quoted_status]) || ActivityPub::TagManager.instance.uri_for(options[:quoted_status])
    return html if url.blank? || html.include?(url)

    <<~HTML.squish
      <p class="quote-inline">RE: #{TextFormatter.shortened_link(url)}</p>#{html}
    HTML
  end
end

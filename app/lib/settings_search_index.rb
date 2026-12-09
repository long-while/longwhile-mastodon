# frozen_string_literal: true

module SettingsSearchIndex
  ENTRIES = {
    profile: {
      keys: %w(
        simple_form.labels.defaults.display_name
        simple_form.labels.defaults.note
        simple_form.labels.defaults.avatar
        simple_form.labels.defaults.header
        simple_form.labels.defaults.fields
        simple_form.labels.defaults.private_account
      ),
      words: %w(프로필 사진 이름 소개 링크 잠금 비공개 프로텍트 읽음),
    },
    display: {
      keys: %w(
        simple_form.labels.defaults.locale
        simple_form.labels.defaults.setting_default_language
        simple_form.labels.defaults.setting_theme
        simple_form.labels.defaults.setting_advanced_layout
        simple_form.labels.defaults.setting_auto_play_gif
        simple_form.labels.defaults.setting_reduce_motion
        simple_form.labels.defaults.setting_display_media
        simple_form.labels.defaults.setting_expand_spoilers
        simple_form.labels.defaults.setting_delete_modal
      ),
      words: %w(테마 다크 라이트 어두운 밝은 색 시간대 언어 덱 움직임 미디어 열람주의),
    },
    filters: {
      keys: %w(),
      words: %w(뮤트 필터 단어 키워드 숨기기),
    },
    notifications: {
      keys: %w(
        notifications.sound_label
        notifications.policy_title
        notifications.push_title
        notifications.push_alerts.mention
        notifications.push_alerts.announcement
        notifications.push_alerts.follow
        notifications.push_alerts.follow_request
        notifications.push_suppress_label
        notifications.administration_emails
      ),
      words: %w(알림음 소리 푸시 메일),
    },
    password: {
      keys: %w(
        simple_form.labels.defaults.email
        simple_form.labels.defaults.password
        settings.two_factor_authentication
      ),
      words: %w(비밀번호 이메일 메일 보안 2단계 OTP 인증),
    },
    login_activities: {
      keys: %w(),
      words: %w(기기 세션 로그인 기록 로그아웃),
    },
    multi_accounts: {
      keys: %w(),
      words: %w(계정 전환 다중 연결),
    },
    follow_cleanup: {
      keys: %w(),
      words: %w(팔로우 팔로워 팔로잉 맞팔 맞팔로우 언팔 언팔로우 정리 끊기 삭제),
    },
    development: {
      keys: %w(),
      words: %w(앱 애플리케이션 토큰 API),
    },
    statuses_cleanup: {
      keys: %w(),
      words: %w(자동 삭제 오래된),
    },
    export: {
      keys: %w(),
      words: %w(백업 내보내기 내려받기 CSV 아카이브),
    },
    delete: {
      keys: %w(),
      words: %w(탈퇴 계정 삭제),
    },
    user_invites: {
      keys: %w(),
      words: %w(초대 링크 코드),
    },
    accounts: {
      keys: %w(),
      words: %w(서버원 사용자 회원 정지),
    },
    settings: {
      keys: %w(
        admin.settings.branding.title
        admin.settings.about.title
        admin.settings.registrations.title
        admin.settings.discovery.title
        admin.settings.content_retention.title
        admin.settings.appearance.title
      ),
      words: %w(서버 가입 규칙 로고),
    },
  }.freeze

  def self.labels_for(key)
    entry = ENTRIES[key&.to_sym]
    return [] if entry.nil?

    entry[:keys].map { |i18n_key| I18n.t(i18n_key, default: '').to_s.strip }.compact_blank.uniq
  end

  def self.words_for(key)
    ENTRIES.dig(key&.to_sym, :words) || []
  end
end

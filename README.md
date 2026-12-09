# 한참 인스턴스 (Mastodon Custom)

> 자캐커뮤를 위한 마스토돈

**한참 인스턴스**는 자캐커뮤 운영과 러닝에 맞춰 고친 마스토돈입니다. 2025년 6월부터 지금까지 200건이 넘는 서버 설치·작업에 쓰였습니다.

마스토돈이 처음인 러너도 바로 쓸 수 있게 화면을 트위터(X)에 가깝게 다듬고, 커뮤니티 운영에 필요한 기능을 더했습니다. 바탕은 Mastodon 4.7.4 입니다.

---

## 주요 기능

### 비공개 커뮤니티 서버

- 로그인하지 않았거나 이 서버에 가입하지 않은 사람에게는 툿이 보이지 않습니다.
- 다른 서버와 연합하지 않으므로 콘텐츠가 밖으로 나가지 않습니다.
- 팔로우 요청은 자동으로 승인됩니다.

### 공지

- **공지 계정(@longwhile)** 의 글은 팔로우하지 않아도 모든 사람의 홈·퍼블릭 타임라인에 보입니다.
- 운영진이 자기 글에서 **공지에 올리기**를 누르면 홈·퍼블릭 위 공지란에 걸리고, 모든 사람에게 공지 알림이 갑니다.
- 일반 툿은 공지로 다루지 않으며 알림도 보내지 않습니다.

### 채팅형 DM

- DM을 메신저처럼 대화방으로 모아 봅니다. 읽음 표시와 대화방 폴더를 지원합니다.
- 권한을 받은 운영진은 서버의 모든 DM을 한 페이지에서 확인할 수 있습니다.

### 답장할 멘션

아직 답하지 않은 멘션만 따로 모아 보여 줍니다. 답할 필요가 없는 멘션은 대기열에서 뺄 수 있습니다.

### 타임라인

- **홈**과 **퍼블릭**을 위쪽 탭으로 오갑니다. 퍼블릭에는 멘션 없는 툿만 모입니다.
- 다른 화면에 다녀와도 읽던 툿부터 다시 보입니다.
- 답글 위에 타래의 시작 툿을 함께 보여 줍니다.
- 알림은 모두 · 멘션 · DM 탭으로 나뉩니다.
- PC 에서는 여러 칼럼을 나란히 쓰는 덱 화면도 고를 수 있습니다.

### 글쓰기

작성창의 서식 도구나 아래 문법으로 툿을 꾸밀 수 있습니다.

| 문법 | 결과 |
| --- | --- |
| `*기울임*` | *기울임* |
| `**굵게**` | **굵게** |
| `***굵은 기울임***` | ***굵은 기울임*** |
| `~~~취소선~~~` | ~~취소선~~ |
| `[u]밑줄[/u]` · `[s]취소선[/s]` | 밑줄 · 취소선 |
| `[color:f00]글자색[/color]` · `[bg:ff0]배경색[/bg]` | 글자색 · 배경색 |
| `[center]` · `[right]` · `[left]` | 문단 정렬 |

- 글자 수는 기본 **1,000자**이고, 관리자가 500자에서 10,000자 사이로 바꿀 수 있습니다.
- 예약 게시를 지원합니다.

### 계정

- 여러 계정을 한 브라우저에 로그인해 두고 바로 전환할 수 있습니다.
- 맞팔로우 · 나만 팔로우 · 나를 팔로우 중인 계정을 골라 한꺼번에 정리할 수 있습니다.
- 팔로잉·팔로워 목록에서 각 계정의 바이오를 바로 볼 수 있습니다.

### 모바일 웹앱

휴대폰 브라우저에서 **앱 설치**를 누르면 홈 화면 앱으로 쓸 수 있습니다. 푸시 알림, 당겨서 새로 고침, 좌우로 밀어 서랍 열기·탭 넘기기를 지원합니다.

### 그 밖에

- 커스텀 이모지
- 북마크를 폴더로 나눠 정리
- 볼 수 있는 툿의 본문 검색
- 타래를 이미지로 캡처(익명화 선택)
- 트위터(X)식 환경설정 화면
- 가독성 좋은 Pretendard 글꼴

---

## 설치

설치 절차는 마스토돈 공식 [독립형(Standalone) 설치 가이드](https://docs.joinmastodon.org/admin/install/)를 따릅니다.

| 구성 요소 | 버전 |
| --- | --- |
| Ruby | 3.3 이상 (3.4.4 권장) |
| Node.js | 20 이상 (24 권장) |
| PostgreSQL | 14 이상 |
| Redis | 7 이상 (Sidekiq 8 이 요구합니다) |
| libvips | 아이폰 HEIC 사진을 받으려면 `libheif-plugin-libde265` 도 필요합니다 |

업데이트한 뒤에는 `RAILS_ENV=production bundle exec rails db:migrate` 를 실행합니다. 툿 검색이 PostgreSQL 의 `pg_trgm` 확장을 켜므로, DB 사용자에게 확장을 만들 권한이 있어야 합니다.

---

## 커스텀 기능 저작권 표시 (Custom Feature Attribution)

> 아래 커스텀 기능은 **한참(@_longwhile)** 이 직접 만들었습니다.
> 이 기능을 쓰거나 다른 서버·포크로 가져가려면, 이용자가 볼 수 있는 곳(서버 소개·푸터·이용약관 등)에
> 아래 출처 중 **하나 이상**을 표기해야 합니다.
>
> The custom features listed below were created by **한참 (@_longwhile)**.
> If you use or port these features to another server or fork, you **must** display **at least one** of the
> credits below somewhere visible on your server (e.g. about page, footer, or terms).

**출처 / Credit**

- Twitter/X: [@_longwhile](https://twitter.com/_longwhile)
- Crepe(크레페): https://kre.pe/QTRx

**대상 기능 / Covered features**

| 기능 | Feature | 주요 파일 (Key files) |
| --- | --- | --- |
| 계정 전환 (다중 계정) | Account switching | `config/initializers/multi_account.rb`, `app/services/multi_accounts/refresh_service.rb` |
| 채팅형 DM · 대화방 폴더 | Chat-style DMs and folders | `app/models/dm_room.rb`, `app/javascript/mastodon/features/messages/index.tsx` |
| 운영진 DM 열람 | Staff DM viewing | `app/policies/status_policy.rb`, `app/lib/account_statuses_filter.rb`, `app/lib/feed_manager.rb`, `app/models/public_feed.rb` |
| 공지 계정 노출 · 공지에 올리기 · 공지 알림 | Announcement account, board and notifications | `app/models/public_feed.rb`, `app/services/fan_out_on_write_service.rb`, `app/services/announce_status_service.rb`, `app/services/announcement_notification_service.rb` |
| 답장할 멘션 | Pending mentions | `app/javascript/mastodon/features/pending-mentions/index.tsx`, `app/javascript/mastodon/selectors/notifications.ts`, `app/models/mention_queue_dismissal.rb` |
| 텍스트 꾸미기 (마크다운 · 색 · 정렬 · 자동 링크) | Text formatting | `app/lib/text_formatter.rb`, `lib/sanitize_ext/sanitize_config.rb`, `app/javascript/mastodon/features/compose/components/formatting_toolbar.tsx` |
| 타래 미리보기 · 스크롤 복원 | Thread preview and scroll restoration | `app/models/thread_head.rb`, `app/javascript/mastodon/components/thread_preview_item.tsx`, `app/javascript/mastodon/utils/scroll_anchor.ts`, `app/javascript/mastodon/reducers/contexts.ts` |
| 모바일 웹앱 | Mobile web app | `app/javascript/mastodon/features/pwa/` |
| 북마크 폴더 | Bookmark folders | `app/models/bookmark_folder.rb` |
| 팔로우 정리 | Follow cleanup | `app/controllers/api/v1/follow_cleanup_controller.rb` |
| 툿 본문 검색 · 검색 범위 제한 | Status text search and search scope | `app/models/status_text_search.rb`, `app/lib/search_query_transformer.rb` |
| 타래 캡처 | Thread capture | `app/javascript/mastodon/features/thread_capture/` |
| 프로텍트 계정 · 관리자 보호 토글 | Protected accounts and admin toggle | `app/policies/account_policy.rb`, `app/controllers/admin/accounts_controller.rb`, `app/models/account.rb` |
| 팔로우 요청 자동 승인 | Auto-approve follow requests | `app/services/follow_service.rb` |

> 이 표기 요청은 한참(@_longwhile)이 만든 커스텀 기능에만 해당합니다. 바탕이 되는 Mastodon 은 아래 AGPL 라이선스를 따릅니다.
> The attribution request applies only to the custom features authored by 한참 (@_longwhile); the base Mastodon project remains under the AGPL license below.

---

## 라이선스 (License)

Copyright (c) 2016-2025 Eugen Rochko (+ [`mastodon authors`](AUTHORS.md))

[LICENSE](LICENSE) 파일에 적힌 대로 GNU Affero General Public License(AGPL) 를 따릅니다.

```text
Copyright (c) 2016-2025 Eugen Rochko & other Mastodon contributors

This program is free software: you can redistribute it and/or modify it under
the terms of the GNU Affero General Public License as published by the Free
Software Foundation, either version 3 of the License, or (at your option) any
later version.

This program is distributed in the hope that it will be useful, but WITHOUT
ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS
FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License for more
details.

You should have received a copy of the GNU Affero General Public License along
with this program. If not, see https://www.gnu.org/licenses/
```

# frozen_string_literal: true

# Paths handled by the React application, which do not:
# - Require indexing
# - Have alternative format representations

%w(
  /blocks
  /bookmarks
  /bookmarks/(*any)
  /collections/(*any)
  /config
  /config/(*any)
  /conversations
  /deck/(*any)
  /directory
  /domain_blocks
  /explore/(*any)
  /favourites
  /follow_cleanup
  /follow_requests
  /followed_tags
  /getting-started
  /home
  /keyboard-shortcuts
  /links/(*any)
  /lists/(*any)
  /messages
  /messages/(*any)
  /mutes
  /notifications_v2/(*any)
  /notifications/(*any)
  /pending-mentions
  /pinned
  /profile/(*any)
  /public
  /local
  /public/remote
  /publish
  /scheduled_statuses
  /search
  /search/posts
  /start/(*any)
  /statuses/(*any)
  /overview
  /overview/about
).each { |path| get path, to: 'home#index' }

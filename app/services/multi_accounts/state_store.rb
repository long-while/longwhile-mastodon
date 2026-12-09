# frozen_string_literal: true

module MultiAccounts
  class StateStore
    KEY_PREFIX = 'multi_account:state:'
    TTL = 15.minutes
    FAILURE_TTL = 1.minute

    RESTORE_TTL = 5.minutes

    MODES = %w(popup redirect).freeze
    DEFAULT_MODE = 'popup'

    SESSION_BINDING_KEY = :multi_account_flow_state

    class InvalidStateError < StandardError; end

    class << self
      include Redisable

      def store!(state:, nonce:, user_id:, redirect_uri:, mode: DEFAULT_MODE)
        data = {
          nonce: nonce,
          user_id: user_id,
          redirect_uri: redirect_uri,
          mode: MODES.include?(mode) ? mode : DEFAULT_MODE,
          created_at: Time.now.utc.iso8601,
          force_login_performed: false,
        }
        redis.setex("#{KEY_PREFIX}#{state}", TTL.to_i, data.to_json)
      end

      def fetch(state)
        raw = redis.get(state_key(state))
        return nil if raw.blank?

        data = JSON.parse(raw).with_indifferent_access
        code = redis.get(code_key(state))
        data[:callback_code] = code if code.present?
        data
      end

      def consume!(state, nonce)
        data = fetch(state)

        if data.blank? || !nonce_matches?(data, nonce)
          # Set a short TTL to prevent rapid retry attacks
          redis.expire("#{KEY_PREFIX}#{state}", FAILURE_TTL.to_i) if data.present?
          raise InvalidStateError, 'Invalid state or nonce'
        end

        raise InvalidStateError, 'Invalid state or nonce' if redis.getdel(state_key(state)).nil?

        code = redis.getdel(code_key(state))
        data[:callback_code] = code if code.present?
        data
      rescue InvalidStateError
        raise
      end

      def consume_for_restore!(state, nonce)
        data = fetch(state)
        raise InvalidStateError, 'Invalid state or nonce' if data.blank? || restore_window_closed?(data)

        consume!(state, nonce)
      end

      def callback_pending?(state, nonce)
        data = fetch(state)
        return false if data.blank? || !nonce_matches?(data, nonce)

        data[:callback_code].blank?
      end

      def mark_force_login!(state)
        update!(state) { |data| data['force_login_performed'] = true }
      end

      def record_callback!(state, code)
        ttl = redis.ttl(state_key(state))
        return nil if ttl.nil? || ttl <= 0

        redis.set(code_key(state), code, nx: true, ex: ttl) ? true : false
      end

      private

      def state_key(state)
        "#{KEY_PREFIX}#{state}"
      end

      def code_key(state)
        "#{KEY_PREFIX}#{state}:code"
      end

      def restore_window_closed?(data)
        created_at = Time.iso8601(data[:created_at].to_s)
        Time.now.utc - created_at > RESTORE_TTL
      rescue ArgumentError
        true
      end

      def nonce_matches?(data, nonce)
        ActiveSupport::SecurityUtils.secure_compare(data[:nonce].to_s, nonce.to_s)
      end

      def update!(state)
        key = state_key(state)
        raw = redis.get(key)
        return nil if raw.blank?

        ttl = redis.ttl(key)
        ttl = TTL.to_i if ttl.nil? || ttl.negative?

        data = JSON.parse(raw)
        yield data
        redis.setex(key, ttl, data.to_json)

        data.with_indifferent_access
      end
    end
  end
end

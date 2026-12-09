# frozen_string_literal: true

class ClientBuild
  DIGEST_LENGTH = 16

  class << self
    def current
      path  = manifest_path
      mtime = File.mtime(path)

      @mutex.synchronize do
        @cached = [path, mtime, digest(path)] unless @cached && @cached[0] == path && @cached[1] == mtime
        @cached[2]
      end
    rescue Errno::ENOENT, Errno::EACCES
      fallback
    end

    def reset!
      @mutex.synchronize { @cached = nil }
    end

    private

    def manifest_path
      Rails.root.join(Vite.config.manifest_path).to_s
    end

    def digest(path)
      Digest::SHA256.file(path).hexdigest.first(DIGEST_LENGTH)
    end

    def fallback
      Mastodon::Version.source_commit.presence&.first(DIGEST_LENGTH)
    end
  end

  @mutex  = Mutex.new
  @cached = nil
end

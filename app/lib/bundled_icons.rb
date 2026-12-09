# frozen_string_literal: true

module BundledIcons
  IMAGES_DIR = Rails.root.join('app', 'javascript', 'images')
  APP_ICON_SOURCE = IMAGES_DIR.join('app-icon.png')
  FAVICON_SOURCE = IMAGES_DIR.join('favicon.png')
  FAVICON_ASSET = 'images/favicon.png'
  APP_ICON_SIZES = SiteUpload::APP_ICON_SIZES

  ICO_IMAGE_OFFSET = 22

  @lock = Mutex.new
  @version = nil
  @renders = Concurrent::Map.new

  class << self
    def app_icon_version
      mtime = APP_ICON_SOURCE.mtime
      current = @version
      return current[:digest] if current && current[:mtime] == mtime

      @lock.synchronize do
        digest = Digest::SHA256.file(APP_ICON_SOURCE).hexdigest.first(12)
        @renders = Concurrent::Map.new unless current&.dig(:digest) == digest
        @version = { mtime: mtime, digest: digest }
        digest
      end
    end

    def app_icon_png(size)
      raise ArgumentError, "unsupported app icon size: #{size}" unless APP_ICON_SIZES.include?(size)

      app_icon_version
      @renders.compute_if_absent(size) { render_app_icon(size) }
    end

    def favicon_ico
      png = File.binread(FAVICON_SOURCE)
      width, height = png.byteslice(16, 8).unpack('NN')
      directory = [0, 1, 1].pack('v3')
      entry = [ico_dimension(width), ico_dimension(height), 0, 0, 1, 32, png.bytesize, ICO_IMAGE_OFFSET].pack('C4v2V2')

      directory + entry + png
    end

    private

    def render_app_icon(size)
      Vips::Image.thumbnail(APP_ICON_SOURCE.to_s, size, height: size, crop: :centre).write_to_buffer('.png')
    end

    def ico_dimension(pixels)
      pixels >= 256 ? 0 : pixels
    end
  end
end

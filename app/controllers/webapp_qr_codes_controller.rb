# frozen_string_literal: true

class WebappQrCodesController < ActionController::Base # rubocop:disable Rails/ApplicationController
  def show
    expires_in 1.day, public: true
    render body: qr_svg, content_type: 'image/svg+xml'
  end

  private

  def site_url
    "#{Rails.configuration.x.use_https ? 'https' : 'http'}://#{Rails.configuration.x.web_domain}/"
  end

  def qr_svg
    RQRCode::QRCode.new(site_url).as_svg(
      color: '000',
      fill: 'fff',
      module_size: 4,
      shape_rendering: 'crispEdges',
      standalone: true,
      use_path: true,
      viewbox: true
    )
  end
end

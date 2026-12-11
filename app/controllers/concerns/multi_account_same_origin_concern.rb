# frozen_string_literal: true

module MultiAccountSameOriginConcern
  extend ActiveSupport::Concern

  private

  def require_same_origin!
    site = request.headers['Sec-Fetch-Site']
    origin = request.origin
    cross_site = site.present? && site != 'same-origin'
    foreign_origin = origin.present? && origin != request.base_url
    unknown_origin = site.blank? && origin.blank?
    return unless cross_site || foreign_origin || unknown_origin

    render json: { error: I18n.t('multi_accounts.errors.cross_origin', locale: :ko) }, status: 403
  end

  def same_origin_navigation?
    site = request.headers['Sec-Fetch-Site']
    return site == 'same-origin' if site.present?
    return request.origin == request.base_url if request.origin.present?

    referer_origin.present? && referer_origin == request.base_url
  end

  def require_same_origin_navigation!
    return if same_origin_navigation?

    render json: { error: I18n.t('multi_accounts.errors.cross_origin', locale: :ko) }, status: 403
  end

  def referer_origin
    uri = Addressable::URI.parse(request.referer.to_s)
    return if uri.scheme.blank? || uri.host.blank?

    uri.port && uri.port != uri.default_port ? "#{uri.scheme}://#{uri.host}:#{uri.port}" : "#{uri.scheme}://#{uri.host}"
  rescue Addressable::URI::InvalidURIError
    nil
  end
end

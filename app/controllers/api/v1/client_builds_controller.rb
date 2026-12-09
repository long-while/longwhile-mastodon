# frozen_string_literal: true

class Api::V1::ClientBuildsController < Api::BaseController
  def show
    render json: { build: ClientBuild.current }
  end
end

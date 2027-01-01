class Taut < Formula
  desc "Make skills and workflows for your coding agent"
  homepage "https://github.com/amilawjsr/taut"
  url "https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.5/taut-studio-0.1.0-beta.5.tgz"
  sha256 "a49338212199a1cd52e2a2561ae821ec1d61e4af92ebd8ba8641fad36a27dc26"
  license "MIT"

  depends_on "node"

  def install
    libexec.install Dir["*"]
    bin.install_symlink libexec/"server/cli.js" => "taut"
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/taut --version")
  end
end

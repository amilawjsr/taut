class Taut < Formula
  desc "Make skills and workflows for your coding agent"
  homepage "https://github.com/amilawjsr/taut"
  url "https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.3/taut-studio-0.1.0-beta.3.tgz"
  sha256 "024dcef8085147e33b9e587f6fd12fad034ee5c5f7055bb0746e6f4dd9bd29af"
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

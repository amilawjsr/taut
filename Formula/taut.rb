class Taut < Formula
  desc "Design how your coding agent works, then install it in your editor"
  homepage "https://github.com/amilawjsr/taut"
  url "https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.2/taut-studio-0.1.0-beta.2.tgz"
  sha256 "5f613ebad04ac78f800bdbd0e2aecd1bb6a74ff7674072749b702c0b7a8e5fe7"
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

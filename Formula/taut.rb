class Taut < Formula
  desc "Make skills and workflows for your coding agent"
  homepage "https://github.com/amilawjsr/taut"
  url "https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.4/taut-studio-0.1.0-beta.4.tgz"
  sha256 "86cd0778c71b8e7b19c860f86c4c6ed126fb2bf93598960987b102caf677b088"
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

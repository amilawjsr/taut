// Writes the Homebrew formula for a release: node scripts/formula.js <taut-studio-x.tgz>
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const sha = createHash('sha256').update(readFileSync(process.argv[2])).digest('hex');
mkdirSync(new URL('../Formula', import.meta.url), { recursive: true });
writeFileSync(new URL('../Formula/taut.rb', import.meta.url), `class Taut < Formula
  desc "Design how your coding agent works, then install it in your editor"
  homepage "https://github.com/amilawjsr/taut"
  url "https://github.com/amilawjsr/taut/releases/download/v${version}/taut-studio-${version}.tgz"
  sha256 "${sha}"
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
`);

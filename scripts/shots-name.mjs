// Loaded by test-browser.sh when it takes pictures: the test's Pi names its owner after this machine's user, and the
// pictures end up in the READMEs.

import { syncBuiltinESMExports } from "node:module";
import os from "node:os";

// The tunnel's test takes no pictures, and signs in to this machine with ssh: it needs the real name.
if (!process.argv[1]?.endsWith("e2e.test.ts")) {
	const { userInfo } = os;
	os.userInfo = (options) => ({ ...userInfo(options), username: "luong" });
	syncBuiltinESMExports();
}

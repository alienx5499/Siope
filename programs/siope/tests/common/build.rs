//! The tests run the built binary: refuse to run against a build older than the source.

use std::path::Path;
use std::time::SystemTime;

pub const SO: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../target/deploy/siope.so");
const SRC: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/src");

fn newest(dir: &Path) -> SystemTime {
    std::fs::read_dir(dir)
        .expect("source directory")
        .map(|e| e.expect("entry").path())
        .map(|p| {
            if p.is_dir() {
                newest(&p)
            } else {
                p.metadata().unwrap().modified().unwrap()
            }
        })
        .max()
        .unwrap_or(SystemTime::UNIX_EPOCH)
}

/// Tests run the built .so, so a source edit without `anchor build` would test old code.
pub fn assert_fresh_build() {
    let so = Path::new(SO);
    assert!(so.exists(), "build first: anchor build");
    assert!(
        so.metadata().unwrap().modified().unwrap() >= newest(Path::new(SRC)),
        "target/deploy/siope.so is older than src/: run anchor build first"
    );
}

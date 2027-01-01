mod convert;
mod html;
mod tree;

use std::io::Write;
use std::time::Instant;

fn main() -> Result<(), tree::Broken> {
    let args: Vec<String> = std::env::args().collect();
    let raw = std::fs::read(&args[1])?;
    let rounds = args.get(2).map_or(Ok(0), |n| n.parse::<usize>())?;
    let mut lines = String::new();
    for _ in 0..rounds {
        let from = Instant::now();
        let size = convert::convert(&raw)?.len();
        lines += &format!("{} {size}\n", from.elapsed().as_nanos());
    }
    let out = if rounds > 0 { lines.into_bytes() } else { convert::convert(&raw)? };
    std::io::stdout().write_all(&out)?;
    Ok(())
}

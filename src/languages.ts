// Language list + per-language sample code for the code editor. Kept free of
// highlight.js so it stays in the main bundle; the heavy grammars load on demand
// (see highlight.ts, dynamically imported when the code view opens).

export interface Language {
  id: string;
  label: string;
  sample: string;
}

// prettier-ignore
export const LANGUAGES: Language[] = [
  { id: "typescript", label: "TypeScript", sample:
`// Fibonacci memo — color.recipes
interface Cache { [n: number]: bigint }

export function fib(n: number, memo: Cache = {}): bigint {
  if (n < 2) return BigInt(n);
  if (memo[n] !== undefined) return memo[n];
  const value = fib(n - 1, memo) + fib(n - 2, memo);
  memo[n] = value;
  return value;
}

const seq = Array.from({ length: 10 }, (_, i) => fib(i));
console.log(\`fib: \${seq.join(", ")}\`);
` },
  { id: "javascript", label: "JavaScript", sample:
`// Debounce — color.recipes
function debounce(fn, wait = 200) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

const log = debounce((msg) => console.log(msg), 300);
log("hello");
` },
  { id: "python", label: "Python", sample:
`# Sieve of Eratosthenes — color.recipes
def primes(limit: int) -> list[int]:
    sieve = [True] * (limit + 1)
    sieve[0] = sieve[1] = False
    for n in range(2, int(limit ** 0.5) + 1):
        if sieve[n]:
            for k in range(n * n, limit + 1, n):
                sieve[k] = False
    return [i for i, ok in enumerate(sieve) if ok]

print(primes(30))
` },
  { id: "ruby", label: "Ruby", sample:
`# Fibonacci — color.recipes
def fib(n)
  return n if n < 2
  a, b = 0, 1
  (n - 1).times { a, b = b, a + b }
  b
end

class Sequence
  attr_reader :count

  def initialize(count)
    @count = count
  end

  def to_a
    (0...@count).map { |i| fib(i) }
  end
end

puts Sequence.new(10).to_a.inspect
` },
  { id: "perl", label: "Perl", sample:
`#!/usr/bin/perl
# Word frequency — color.recipes
use strict;
use warnings;

my %count;
while (my $line = <STDIN>) {
    for my $word (split /\\s+/, lc $line) {
        $count{$word}++;
    }
}

for my $word (sort { $count{$b} <=> $count{$a} } keys %count) {
    printf "%4d  %s\\n", $count{$word}, $word;
}
` },
  { id: "rust", label: "Rust", sample:
`// Greatest common divisor — color.recipes
fn gcd(mut a: u64, mut b: u64) -> u64 {
    while b != 0 {
        let t = b;
        b = a % b;
        a = t;
    }
    a
}

fn main() {
    let pair = (48, 18);
    println!("gcd{:?} = {}", pair, gcd(pair.0, pair.1));
}
` },
  { id: "go", label: "Go", sample:
`// Worker pool — color.recipes
package main

import "fmt"

func worker(id int, jobs <-chan int, out chan<- int) {
	for j := range jobs {
		out <- j * j
	}
}

func main() {
	jobs := make(chan int, 5)
	for i := 1; i <= 5; i++ {
		jobs <- i
	}
	close(jobs)
	fmt.Println("started")
}
` },
  { id: "c", label: "C", sample:
`/* FizzBuzz — color.recipes */
#include <stdio.h>

int main(void) {
    for (int i = 1; i <= 15; i++) {
        if (i % 15 == 0) printf("FizzBuzz\\n");
        else if (i % 3 == 0) printf("Fizz\\n");
        else if (i % 5 == 0) printf("Buzz\\n");
        else printf("%d\\n", i);
    }
    return 0;
}
` },
  { id: "swift", label: "Swift", sample:
`// Fibonacci — color.recipes
import Foundation

func fib(_ n: Int) -> Int {
    guard n > 1 else { return n }
    var a = 0, b = 1
    for _ in 2...n {
        (a, b) = (b, a + b)
    }
    return b
}

let sequence = (0..<10).map { fib($0) }
print("fib:", sequence)
` },
  { id: "css", label: "CSS", sample:
`/* Card component — color.recipes */
:root {
  --radius: 12px;
  --accent: #3b82f6;
}

.card {
  display: flex;
  gap: 1rem;
  padding: 16px 20px;
  border-radius: var(--radius);
  background: #ffffff;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
}

.card:hover {
  border-color: var(--accent);
}
` },
  { id: "html", label: "HTML", sample:
`<!doctype html>
<!-- Landing page — color.recipes -->
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>color.recipes</title>
  </head>
  <body class="home">
    <main id="app">
      <h1>Hello, world</h1>
      <a href="/docs" data-role="link">Docs &rarr;</a>
    </main>
  </body>
</html>
` },
  { id: "json", label: "JSON", sample:
`{
  "name": "color.recipes",
  "version": 2,
  "tags": ["warm", "retro"],
  "roles": {
    "background": "#2b2118",
    "foreground": "#ecf0f1"
  },
  "enabled": true,
  "ratio": 1.618
}
` },
  { id: "bash", label: "Bash", sample:
`#!/usr/bin/env bash
# Backup helper — color.recipes
set -euo pipefail

SRC="\${1:-.}"
DEST="backup-$(date +%F).tar.gz"

if [ -d "$SRC" ]; then
  tar -czf "$DEST" "$SRC"
  echo "wrote $DEST"
else
  echo "no such dir: $SRC" >&2
  exit 1
fi
` },
];

export function sampleFor(langId: string): string {
  return (LANGUAGES.find((l) => l.id === langId) ?? LANGUAGES[0]).sample;
}

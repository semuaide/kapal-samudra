#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const BOOKS = [
  { id: 1, title: "Endurance", author: "Alfred Lansing", isbn: "9780465062881" },
  { id: 2, title: "The Wager", author: "David Grann", isbn: "9780385534260" },
  { id: 3, title: "In the Heart of the Sea", author: "Nathaniel Philbrick", isbn: "9780141001821" },
  { id: 4, title: "Treasure Island", author: "Robert Louis Stevenson", isbn: "9780141321004" },
  { id: 5, title: "Moby-Dick", author: "Herman Melville", isbn: "9780142437247" },
  { id: 6, title: "Guns, Germs, and Steel", author: "Jared Diamond", isbn: "9780393317558" },
  { id: 7, title: "The Old Man and the Sea", author: "Ernest Hemingway", isbn: "9780684801223" },
  { id: 8, title: "Kon-Tiki", author: "Thor Heyerdahl", isbn: "9780671726522" },
  { id: 9, title: "The Lost City of Z", author: "David Grann", isbn: "9781400078455" },
  { id: 10, title: "Twenty Thousand Leagues Under the Sea", author: "Jules Verne", isbn: "9780553212525" },
  { id: 11, title: "Over the Edge of the World", author: "Laurence Bergreen", isbn: "9780060936389" },
  { id: 12, title: "Longitude", author: "Dava Sobel", isbn: "9780802715296" },
  { id: 13, title: "The Republic of Pirates", author: "Colin Woodard", isbn: "9780156034623" },
  { id: 14, title: "Two Years Before the Mast", author: "Richard Henry Dana Jr.", isbn: "9780140390087" },
  { id: 15, title: "Sailing Alone Around the World", author: "Joshua Slocum", isbn: "9780486203263" },
  { id: 16, title: "Under the Black Flag", author: "David Cordingly", isbn: "9780156005494" },
  { id: 17, title: "1421", author: "Gavin Menzies", isbn: "9780060540944" },
  { id: 18, title: "The Wide Wide Sea", author: "Hampton Sides", isbn: "9780385544764" },
  { id: 19, title: "Dead Wake", author: "Erik Larson", isbn: "9780307408860" },
  { id: 20, title: "Life of Pi", author: "Yann Martel", isbn: "9780156027328" },
];

const outDir = "/workspace/kapal-samudra/public/covers";

async function downloadCover(book) {
  const dest = path.join(outDir, String(book.id).padStart(2, "0") + ".jpg");
  const urls = [
    `https://covers.openlibrary.org/b/isbn/${book.isbn}-M.jpg?default=false`,
    `https://covers.openlibrary.org/b/isbn/${book.isbn}-L.jpg?default=false`,
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, { redirect: "follow" });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 2500) {
          fs.writeFileSync(dest, buf);
          return { id: book.id, ok: true, bytes: buf.length, src: "isbn" };
        }
      }
    } catch {}
  }
  // Fallback: Open Library search API by title + author
  try {
    const q = encodeURIComponent(`${book.title} ${book.author}`);
    const sRes = await fetch(`https://openlibrary.org/search.json?q=${q}&limit=5`);
    if (sRes.ok) {
      const data = await sRes.json();
      for (const doc of data.docs || []) {
        if (doc.cover_i) {
          const cRes = await fetch(`https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`, { redirect: "follow" });
          if (cRes.ok) {
            const buf = Buffer.from(await cRes.arrayBuffer());
            if (buf.length > 2500) {
              fs.writeFileSync(dest, buf);
              return { id: book.id, ok: true, bytes: buf.length, src: "search:" + doc.cover_i };
            }
          }
        }
      }
    }
  } catch {}
  return { id: book.id, ok: false, bytes: 0, src: "failed" };
}

const results = await Promise.all(BOOKS.map(downloadCover));
const ok = results.filter(r => r.ok).length;
console.log(`Downloaded ${ok}/20 Open Library covers`);
for (const r of results) {
  if (!r.ok) console.log("FAILED:", r);
}

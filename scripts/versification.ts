/**
 * eBible.org numbers its German texts like the King James Version and leaves the original
 * numbers in the text ("(051-14)", "[8:27]"). This module restores the German numbering
 * (Psalm titles are verse 1, Joel has four chapters, Malachi three, …) and removes the remnants.
 *
 * The mapping follows the Hebrew text (as published by the Copenhagen Alliance, eng → org) and
 * was checked against the remnants and the verse counts of German Bibles. Two exceptions, where
 * German Bibles differ from it: Nehemiah 7 keeps its 73 verses, and the New Testament ends
 * Acts 19 with verse 40, 2 Corinthians 13 with 13, 3 John with 15 and Revelation 12 with 18.
 */
import type { Block, BookData, Chapter, Inline } from '../src/lib/types.ts';

export type GermanText = 'deu1951' | 'deu1912' | 'deuelo';
export const isGermanText = (id: string): id is GermanText => id === 'deu1951' || id === 'deu1912' || id === 'deuelo';

interface Ref {
  c: number;
  v: number;
}

/** [chapter, first verse, last verse, new chapter, new first verse] */
type Rule = [number, number, number, number, number];
const RULES: Record<string, Rule[]> = {
  GEN: [[31, 55, 55, 32, 1], [32, 1, 32, 32, 2]],
  EXO: [[8, 1, 4, 7, 26], [8, 5, 32, 8, 1], [22, 1, 1, 21, 37], [22, 2, 31, 22, 1]],
  LEV: [[6, 1, 7, 5, 20], [6, 8, 30, 6, 1]],
  NUM: [[16, 36, 50, 17, 1], [17, 1, 13, 17, 16], [29, 40, 40, 30, 1], [30, 1, 16, 30, 2]],
  DEU: [[12, 32, 32, 13, 1], [13, 1, 18, 13, 2], [22, 30, 30, 23, 1], [23, 1, 25, 23, 2], [29, 1, 1, 28, 69], [29, 2, 29, 29, 1]],
  '1SA': [[21, 1, 15, 21, 2], [23, 29, 29, 24, 1], [24, 1, 22, 24, 2]],
  '2SA': [[18, 33, 33, 19, 1], [19, 1, 43, 19, 2]],
  '1KI': [[4, 21, 34, 5, 1], [5, 1, 18, 5, 15], [22, 44, 53, 22, 45]],
  '2KI': [[11, 21, 21, 12, 1], [12, 1, 21, 12, 2]],
  '1CH': [[6, 1, 15, 5, 27], [6, 16, 81, 6, 1], [12, 5, 40, 12, 6]],
  '2CH': [[2, 1, 1, 1, 18], [2, 2, 18, 2, 1], [14, 1, 1, 13, 23], [14, 2, 15, 14, 1]],
  NEH: [[4, 1, 6, 3, 33], [4, 7, 23, 4, 1], [9, 38, 38, 10, 1], [10, 1, 39, 10, 2]],
  JOB: [[41, 1, 8, 40, 25], [41, 9, 34, 41, 1]],
  ECC: [[5, 1, 1, 4, 17], [5, 2, 20, 5, 1]],
  SNG: [[6, 13, 13, 7, 1], [7, 1, 13, 7, 2]],
  // 64:1 is the second half of 63:19
  ISA: [[9, 1, 1, 8, 23], [9, 2, 21, 9, 1], [64, 1, 1, 63, 19], [64, 2, 12, 64, 1]],
  JER: [[9, 1, 1, 8, 23], [9, 2, 26, 9, 1]],
  EZK: [[20, 45, 49, 21, 1], [21, 1, 32, 21, 6]],
  DAN: [[4, 1, 3, 3, 31], [4, 4, 37, 4, 1], [5, 31, 31, 6, 1], [6, 1, 28, 6, 2]],
  HOS: [[1, 10, 11, 2, 1], [2, 1, 23, 2, 3], [11, 12, 12, 12, 1], [12, 1, 14, 12, 2], [13, 16, 16, 14, 1], [14, 1, 9, 14, 2]],
  JOL: [[2, 28, 32, 3, 1], [3, 1, 21, 4, 1]],
  JON: [[1, 17, 17, 2, 1], [2, 1, 10, 2, 2]],
  MIC: [[5, 1, 1, 4, 14], [5, 2, 15, 5, 1]],
  NAM: [[1, 15, 15, 2, 1], [2, 1, 13, 2, 2]],
  ZEC: [[1, 18, 21, 2, 1], [2, 1, 13, 2, 5]],
  MAL: [[4, 1, 6, 3, 19]],
  ACT: [[19, 41, 41, 19, 40]],
  '2CO': [[13, 13, 14, 13, 12]],
};

/** Psalms whose title is verse 1 */
const TITLED = new Set([
  3, 4, 5, 6, 7, 8, 9, 12, 13, 18, 19, 20, 21, 22, 30, 31, 34, 36, 38, 39, 40, 41, 42, 44, 45, 46, 47, 48, 49, 51, 52, 53, 54, 55,
  56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 67, 68, 69, 70, 75, 76, 77, 80, 81, 83, 84, 85, 88, 89, 92, 102, 108, 140, 142,
]);
/** Psalms whose title takes up verses 1 and 2; the second part starts with these words */
const LONG_TITLES: Record<number, Record<'deu1912' | 'deuelo', string>> = {
  51: { deu1912: 'da der Prophet Nathan', deuelo: 'als der Prophet Nathan' },
  52: { deu1912: 'da Doeg', deuelo: 'als Doeg' },
  54: { deu1912: 'da die von Siph', deuelo: 'als die Siphiter' },
  60: { deu1912: 'da er gestritten hatte', deuelo: 'als er stritt' },
};
/** End of the title where the text has no remnants: number of sentences, or the first words after it */
const TITLE_END: Record<'deu1912' | 'deuelo', { usual: number; other: Record<number, number | string> }> = {
  deu1912: { usual: 1, other: { 18: 'Herzlich lieb', 88: 2 } },
  deuelo: {
    usual: 2,
    other: { 3: 1, 7: 1, 18: 'Ich liebe dich', 34: 1, 38: 1, 54: 'Gott, durch deinen Namen', 59: 1, 63: 1, 68: 3, 75: 1, 88: 1, 89: 1, 102: 1 },
  },
};

/** New number of a verse that stays in one piece. */
export function germanRef(book: string, c: number, v: number): Ref {
  if (book === 'PSA' && TITLED.has(c)) {
    // 13:5 and 13:6 are one verse
    if (c === 13 && v === 6) return { c, v: 6 };
    return { c, v: v + (c in LONG_TITLES ? 2 : 1) };
  }
  if (book === 'PSA') return { c, v };
  // 13:13 belongs to verse 12, the last verse is 13
  if (book === '2CO' && c === 13 && v >= 13) return { c, v: v - 1 };
  const rule = RULES[book]?.find(([rc, from, to]) => rc === c && v >= from && v <= to);
  return rule ? { c: rule[3], v: rule[4] + v - rule[1] } : { c, v };
}

/** Stands for a remnant in the middle of a verse, i.e. a place where the German text starts a new verse. */
const CUT = '\uE000';

/** Verses that are split: the new numbers and – without a remnant – the first words of the second part. */
function splitVerse(id: GermanText, book: string, c: number, v: number, text: string): { ref: Ref; text: string }[] | undefined {
  const at = (...refs: [Ref, string?][]) => {
    const cuts = [...text.matchAll(new RegExp(CUT, 'g'))].map((m) => m.index);
    const starts = cuts.length === refs.length - 1 ? cuts : refs.slice(1).map(([, words]) => (words ? text.indexOf(words) : -1));
    if (starts.some((s, i) => s <= (starts[i - 1] ?? 0))) throw new Error(`${id} ${book} ${c}:${v}: cannot split „${text}“`);
    return refs.map(([ref], i) => ({ ref, text: text.slice(i ? starts[i - 1] : 0, starts[i]) }));
  };

  if (book === 'PSA' && v === 1 && TITLED.has(c)) {
    let start: string | undefined;
    if (id !== 'deu1951') {
      const end = TITLE_END[id].other[c] ?? TITLE_END[id].usual;
      if (typeof end === 'string') start = end;
      else start = text.split(/(?<=\.) /).slice(end).join(' ') || undefined;
    }
    if (!(c in LONG_TITLES)) return at([{ c, v: 1 }], [{ c, v: 2 }, start]);
    return at([{ c, v: 1 }], [{ c, v: 2 }, id === 'deu1951' ? undefined : LONG_TITLES[c][id]], [{ c, v: 3 }, start]);
  }
  switch (`${book} ${c}:${v}`) {
    case '1SA 20:42':
      return at([{ c: 20, v: 42 }], [{ c: 21, v: 1 }]);
    case '1KI 22:42':
      return id === 'deu1912' ? at([{ c, v: 42 }], [{ c, v: 43 }]) : undefined;
    case '1KI 22:43':
      return id === 'deu1912' ? [{ ref: { c, v: 44 }, text }] : at([{ c, v: 43 }], [{ c, v: 44 }]);
    case '1CH 12:4':
      return at([{ c, v: 4 }], [{ c, v: 5 }, 'Jer']);
    case '3JN 1:14':
      return at([{ c, v: 14 }], [{ c, v: 15 }, 'Friede sei mit dir!']);
    case 'REV 13:1':
      return at([{ c: 12, v: 18 }], [{ c: 13, v: 1 }, 'und sah ein Tier']);
  }
  return undefined;
}

const REMNANT: Record<GermanText, RegExp> = {
  deu1951: /\s*\(\d+-\d+b?\)\s*/g,
  deu1912: /\s*\[(?:\d+:\d+|1b)\]\s*/g,
  deuelo: /\s*\(\d+:\d+\)\s*/g,
};
const isVerse = (x: Inline): x is { v: number } => typeof x === 'object' && 'v' in x;

/** Converts a book from the numbering of the King James Version to the German one. */
export function toGermanVerses(id: GermanText, book: BookData): BookData {
  const chapters: Chapter[] = [];
  let last: Ref = { c: 0, v: 0 };

  for (const chapter of book.chapters) {
    let old = 0;
    /** headings and blank lines go to the chapter of the verse that follows them */
    let waiting: Block[] = [];
    for (const block of chapter.blocks) {
      if (!block.c.some(isVerse) && (old === 0 || 'h' in block || block.p === 'b')) {
        waiting.push(block);
        continue;
      }
      let c: Inline[] = [];
      const flush = () => {
        if (c.length) chapters.at(-1)!.blocks.push({ ...block, c } as Block);
        c = [];
      };
      const start = (ref: Ref) => {
        if (ref.c !== last.c) {
          flush();
          chapters.push({ n: ref.c, blocks: [] });
        }
        if (waiting.length) {
          flush();
          chapters.at(-1)!.blocks.push(...waiting);
          waiting = [];
        }
        if (ref.c !== last.c || ref.v !== last.v) c.push({ v: ref.v });
        last = ref;
      };
      const append = (text: string) => {
        const t = text.replaceAll(CUT, ' ').replace(/\s+/g, ' ');
        const prev = c.at(-1);
        if (typeof prev === 'string') c[c.length - 1] = `${prev.trimEnd()} ${t.trimStart()}`;
        else c.push(c.length ? t.trimStart() : t);
      };
      block.c.forEach((x, i) => {
        if (isVerse(x)) {
          old = x.v;
          // split verses set their numbers together with the text
          const text = block.c[i + 1];
          const parts = typeof text === 'string' ? splitVerse(id, book.id, chapter.n, old, clean(id, text)) : undefined;
          if (parts)
            for (const part of parts) {
              start(part.ref);
              append(part.text.trim());
            }
          else start(germanRef(book.id, chapter.n, old));
        } else if (typeof x === 'string') {
          const prev = block.c[i - 1];
          const first = i > 0 && isVerse(prev);
          const text = clean(id, x);
          if (first && splitVerse(id, book.id, chapter.n, old, text)) return;
          append(text);
        } else c.push(x);
      });
      flush();
    }
    if (waiting.length) chapters.at(-1)!.blocks.push(...waiting);
  }
  // the last string of a paragraph may end with a space where the next verse moved to another chapter
  for (const ch of chapters)
    for (const b of ch.blocks) {
      const end = b.c.at(-1);
      if (typeof end === 'string') b.c[b.c.length - 1] = end.trimEnd();
    }
  return { ...book, chapters };
}

/** Removes a remnant at the start of a verse and marks those inside of it. */
const clean = (id: GermanText, text: string) =>
  text.replace(REMNANT[id], (_, pos: number) => (pos === 0 ? '' : CUT));

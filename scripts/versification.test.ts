import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseReference, resolveRanges } from '../src/lib/reference.ts';
import { selectRange } from '../src/lib/select.ts';
import type { BookData, TranslationIndex } from '../src/lib/types.ts';
import { germanRef } from './versification.ts';

const json = <T,>(...p: string[]): T => JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'bibles', ...p), 'utf8'));
const GERMAN = ['deu1951', 'deu1912', 'deuelo'];

/** Plain text of a reference, as it would be printed. */
function text(id: string, ref: string): string {
  const [range] = resolveRanges(parseReference(ref), json<TranslationIndex>(id, 'index.json'));
  return selectRange(json<BookData>(id, `${range.book}.json`), range)
    .flatMap((ch) => ch.blocks.flatMap((b) => b.c.map((x) => (typeof x === 'string' ? x : 't' in x ? x.t : ''))))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('germanRef', () => {
  it('maps the numbering of the King James Version', () => {
    expect(germanRef('PSA', 51, 10)).toEqual({ c: 51, v: 12 });
    expect(germanRef('PSA', 23, 1)).toEqual({ c: 23, v: 1 });
    expect(germanRef('JOL', 2, 28)).toEqual({ c: 3, v: 1 });
    expect(germanRef('MAL', 4, 2)).toEqual({ c: 3, v: 20 });
    expect(germanRef('JHN', 3, 16)).toEqual({ c: 3, v: 16 });
  });
});

describe.each(GERMAN)('German numbering of %s', (id) => {
  const index = json<TranslationIndex>(id, 'index.json');

  it.each([
    ['Ps 51,12', /reines Herz/],
    ['Ps 3,1', /Absalom.*floh|floh.*Absalom/],
    ['Ps 46,11', /erkenne/],
    ['Ps 13,6', /(vertrau|hoffe|traue).*(singen|besingen)/],
    ['Mal 3,20', /Sonne der Gerechtigkeit/],
    ['Joel 3,1', /Geist/],
    ['Joel 4,1', /Juda/],
    ['Jes 8,23', /Sebulon/],
    ['Jes 9,5', /Kind/],
    ['Micha 5,1', /Bethlehem/],
    ['Jona 2,1', /Fisch/],
    ['1. Mose 32,1', /Laban/],
    ['1. Sam 21,1', /Jonat/],
    ['1. Kön 22,44', /Höhen/],
    ['1. Chr 12,5', /^Jeremia/],
    ['Hiob 40,25', /Leviathan|Krokodil/],
    ['Offb 12,18', /Meeres\W*$/],
    ['Offb 13,1', /Tier/],
    ['3. Joh 15', /Friede/],
    ['2. Kor 13,13', /Gnade/],
  ])('%s', (ref, expected) => {
    // 3 John has a single chapter
    expect(text(id, ref.replace('3. Joh 15', '3. Joh 1,15'))).toMatch(expected);
  });

  it('numbers every chapter without gaps and has no remnants of other numbers', () => {
    for (const { id: bookId, verses } of index.books) {
      const book = json<BookData>(id, `${bookId}.json`);
      expect(book.chapters.map((c) => c.n), bookId).toEqual(verses.map((_, i) => i + 1));
      for (const ch of book.chapters) {
        const numbers = ch.blocks.flatMap((b) => b.c.flatMap((x) => (typeof x === 'object' && 'v' in x ? [x.v] : [])));
        expect(numbers, `${bookId} ${ch.n}`).toEqual(Array.from({ length: verses[ch.n - 1] }, (_, i) => i + 1));
      }
      expect(JSON.stringify(book), bookId).not.toMatch(/[([]\d+[-:]\d+[a-z]?[)\]]|\[\d+[a-z]\]|\uE000/);
    }
  });
});

import { alphabetFor, letterOf, nearestLetter } from '@/lib/alphabet';

describe('alphabet (launcher)', () => {
  it('scoate diacriticele din prima litera', () => {
    expect(letterOf('Școala', 'ro')).toBe('S');
    expect(letterOf('Ärger', 'de')).toBe('A');
    expect(letterOf('  îndrăzneală', 'ro')).toBe('I');
  });

  it('pune cifrele si semnele sub #', () => {
    expect(letterOf('1 Petru', 'de')).toBe('#');
    expect(letterOf('', 'de')).toBe('#');
    expect(letterOf('„Citat"', 'ro')).toBe('#');
  });

  it('foloseste alfabetul rus pentru rusa', () => {
    expect(letterOf('Благодать', 'ru')).toBe('Б');
    expect(letterOf('Йог', 'ru')).toBe('И');
    expect(alphabetFor('ru')).not.toContain('Z');
    expect(alphabetFor('de')).toContain('Z');
  });

  it('gaseste cea mai apropiata litera cu texte', () => {
    const letters = alphabetFor('de');
    const have = new Set(['B', 'F']);
    expect(nearestLetter(0, letters, have)).toBe('B');
    expect(nearestLetter(letters.indexOf('C'), letters, have)).toBe('B');
    expect(nearestLetter(letters.indexOf('D'), letters, have)).toBe('F');
    expect(nearestLetter(0, letters, new Set())).toBeNull();
  });
});

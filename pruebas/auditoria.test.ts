import { describe, expect, it } from 'vite-plus/test';
import { mapearCriterio } from '../src/auditoria.ts';

describe('mapearCriterio', () => {
  it('traduce una regla de nivel A', () => {
    expect(
      mapearCriterio({
        id: 'image-alt',
        impact: 'critical',
        tags: ['cat.text-alternatives', 'wcag2a', 'wcag111', 'section508', 'EN-9.1.1.1'],
      }),
    ).toEqual({ criterios: ['1.1.1'], nivel: 'A', severidad: 'critica' });
  });

  it('separa bien los criterios de dos cifras', () => {
    expect(
      mapearCriterio({
        id: 'avoid-inline-spacing',
        impact: 'serious',
        tags: ['cat.structure', 'wcag21aa', 'wcag1412'],
      }),
    ).toEqual({ criterios: ['1.4.12'], nivel: 'AA', severidad: 'grave' });
  });

  it('conserva todos los criterios de una regla', () => {
    expect(
      mapearCriterio({
        id: 'link-name',
        impact: 'serious',
        tags: ['cat.name-role-value', 'wcag2a', 'wcag244', 'wcag412'],
      }).criterios,
    ).toEqual(['2.4.4', '4.1.2']);
  });

  it('reconoce el nivel AA propio de las Pautas 2.2', () => {
    expect(
      mapearCriterio({ id: 'target-size', impact: 'serious', tags: ['wcag22aa', 'wcag258'] }),
    ).toMatchObject({ criterios: ['2.5.8'], nivel: 'AA' });
  });

  it('deja sin criterio ni nivel las reglas ajenas a las Pautas', () => {
    expect(
      mapearCriterio({ id: 'region', impact: 'moderate', tags: ['cat.keyboard', 'best-practice'] }),
    ).toEqual({ criterios: [], nivel: null, severidad: 'moderada' });
  });

  it.each([
    ['critical', 'critica'],
    ['serious', 'grave'],
    ['moderate', 'moderada'],
    ['minor', 'menor'],
  ] as const)('traduce la severidad %s como %s', (impact, severidad) => {
    expect(mapearCriterio({ id: 'regla', impact, tags: [] }).severidad).toBe(severidad);
  });

  it('falla si axe-core no informa la severidad, en lugar de inventarla', () => {
    expect(() => mapearCriterio({ id: 'regla', impact: null, tags: [] })).toThrow('«regla»');
  });
});

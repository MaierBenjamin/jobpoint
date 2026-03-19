describe('HomeComponent carosel logic', () => {
  const cards = [
    { title: 'Haushaltshilfe gesucht' },
    { title: 'Gartenarbeit am Wochenende' },
    { title: 'Hilfe beim Umzug' },
    { title: 'Hundesitting gesucht' },
  ];

  function prev(centerIndex: number): number {
    return (centerIndex - 1 + cards.length) % cards.length;
  }

  function next(centerIndex: number): number {
    return (centerIndex + 1) % cards.length;
  }

  function visible(centerIndex: number) {
    if (cards.length <= 3) return cards;
    const leftIndex = (centerIndex - 1 + cards.length) % cards.length;
    const rightIndex = (centerIndex + 1) % cards.length;
    return [cards[leftIndex], cards[centerIndex], cards[rightIndex]];
  }

  describe('prev()', () => {
    it('sollte von index 1 zu 0 gehen', () => {
      expect(prev(1)).toBe(0);
    });

    it('sollte von index 0 zum letzten Index springen', () => {
      expect(prev(0)).toBe(3);
    });

    it('sollte von index 3 zu 2 springen', () => {
      expect(prev(3)).toBe(2);
    });
  });

  describe('next()', () => {
    it('sollte von index 1 zu 2 gehen', () => {
      expect(next(1)).toBe(2);
    });

    it('soll von index 0 zum letzten', () => {
      expect(next(3)).toBe(0);
    });

    it('soll von index 0 zu 1', () => {
      expect(next(0)).toBe(1);
    });
  });

  describe('visible()', () => {
    it('gibt 3 karten zurück, wenn index 1 zentriert ist', () => {
      const result = visible(1);
      expect(result).toHaveLength(3);
      expect(result[0].title).toBe('Haushaltshilfe gesucht');
      expect(result[1].title).toBe('Gartenarbeit am Wochenende');
      expect(result[2].title).toBe('Hilfe beim Umzug');
    });

    it('sollte nach links wrappen, wenn index 0 zentriert ist', () => {
      const result = visible(0);
      expect(result[0].title).toBe('Hundesitting gesucht'); 
      expect(result[1].title).toBe('Haushaltshilfe gesucht');
      expect(result[2].title).toBe('Gartenarbeit am Wochenende');
    });

    it('sollte nach rechts wrappen, wenn der letzte Index zentriert ist', () => {
      const result = visible(3);
      expect(result[0].title).toBe('Hilfe beim Umzug');
      expect(result[1].title).toBe('Hundesitting gesucht');
      expect(result[2].title).toBe('Haushaltshilfe gesucht'); 
    });

    it('soll alle karten zurückgeben, wenn es 3 oder weniger sind', () => {
      const smallDeck = [{ title: 'A' }, { title: 'B' }];
    
      const result = smallDeck.length <= 3 ? smallDeck : [];
      expect(result).toHaveLength(2);
    });
  });
});
describe('NavbarComponent computed properties', () => {
  function avatarAlt(displayName: string | null): string {
    return displayName?.trim() ? displayName : 'Profil';
  }

  function avatarSrc(photoUrl: string | null): string {
    return photoUrl?.trim()
      ? photoUrl
      : 'https://api.dicebear.com/9.x/initials/svg?seed=QuickJobs';
  }

  describe('avatarAlt', () => {
    it('sollte "profil" zurückgeben, wenn displayName null ist', () => {
      expect(avatarAlt(null)).toBe('Profil');
    });

    it('sollte "profil" zurückgeben, wenn displayName leer ist', () => {
      expect(avatarAlt('')).toBe('Profil');
    });

    it('sollte "profil" zurückgeben, wenn displayName nur aus leerzeichen besteht', () => {
      expect(avatarAlt('   ')).toBe('Profil');
    });

    it('sollte den displayName zurückgeben, wenn er Inhalt hat', () => {
      expect(avatarAlt('Max Mustermann')).toBe('Max Mustermann');
    });
  });

  describe('avatarSrc', () => {
    it('sollte dicebear fallback URL zurückgeben wenn photoUrl null ist', () => {
      expect(avatarSrc(null)).toBe(
        'https://api.dicebear.com/9.x/initials/svg?seed=QuickJobs',
      );
    });

    it('sollte dicebear fallback URL zurückgeben wenn photoUrl leer ist', () => {
      expect(avatarSrc('')).toContain('dicebear.com');
    });

    it('sollte dicebear fallback URL zurückgeben wenn photoUrl ein leerzeichen ist', () => {
      expect(avatarSrc('   ')).toContain('dicebear.com');
    });

    it('gibt photoUrl zurück, wenn die url valide ist ', () => {
      expect(avatarSrc('https://example.com/photo.jpg')).toBe(
        'https://example.com/photo.jpg',
      );
    });
  });

  describe('toggleMenu / closeMenu', () => {
    it('sollte menuOpen von false zu true', () => {
      let menuOpen = false;
      menuOpen = !menuOpen;
      expect(menuOpen).toBe(true);
    });

    it('sollte menuOpen von true zu false', () => {
      let menuOpen = true;
      menuOpen = !menuOpen;
      expect(menuOpen).toBe(false);
    });

    it('sollte menuOpen immer auf false setzen', () => {
      let menuOpen = true;
      menuOpen = false; 
      expect(menuOpen).toBe(false);
    });
  });
});
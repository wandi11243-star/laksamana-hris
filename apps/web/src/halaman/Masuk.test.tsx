import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Masuk } from './Masuk';
import { PenyediaAuth } from '../lib/auth';

describe('Masuk', () => {
  it('validates empty submit in Indonesian', async () => {
    render(
      <MemoryRouter>
        <PenyediaAuth>
          <Masuk />
        </PenyediaAuth>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/nama dan PIN/i);
  });
});

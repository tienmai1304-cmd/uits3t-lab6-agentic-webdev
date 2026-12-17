import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useArrowNavigation } from './useArrowNavigation';

function List() {
  const ref = useArrowNavigation<HTMLDivElement>('a');
  return (
    <div ref={ref}>
      <label>
        Filter <input />
      </label>
      <a href="#1">One</a>
      <a href="#2">Two</a>
      <a href="#3">Three</a>
    </div>
  );
}
const link = (name: string) => screen.getByRole('link', { name });

describe('useArrowNavigation', () => {
  it('moves with arrows, stops at both ends and supports Home/End', async () => {
    render(<List />);
    link('One').focus();
    await userEvent.keyboard('{ArrowUp}');
    expect(link('One')).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(link('Three')).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(link('One')).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(link('Three')).toHaveFocus();
  });

  it('leaves keys alone while a text field has focus and keeps Tab working', async () => {
    render(<List />);
    await userEvent.type(screen.getByRole('textbox'), 'ab{ArrowLeft}c');
    expect(screen.getByRole('textbox')).toHaveValue('acb');
    expect(screen.getByRole('textbox')).toHaveFocus();
    await userEvent.tab();
    await userEvent.tab();
    expect(link('Two')).toHaveFocus();
  });
});

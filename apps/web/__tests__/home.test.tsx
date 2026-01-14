import { render, screen } from '@testing-library/react';
import HomePage from '@/app/page';

describe('Home page', () => {
  it('renders', () => {
    render(<HomePage />);
    expect(
      screen.getByRole('heading', {
        name: /to get started, edit the page\.tsx file/i,
      })
    ).toBeInTheDocument();
  });
});

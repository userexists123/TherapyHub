import { render, screen } from '@testing-library/react';
import HomePage from '../app/page';

describe('Home page', () => {
  it('renders the polished portfolio landing page', () => {
    render(<HomePage />);

    expect(
      screen.getByRole('heading', {
        name: /role-aware scheduling, benefits, auditability, and safer booking flows\./i,
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole('heading', {
        name: /v1 release highlights/i,
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole('link', {
        name: /sign in/i,
      })
    ).toHaveAttribute('href', '/login');

    expect(
      screen.getByRole('link', {
        name: /create account/i,
      })
    ).toHaveAttribute('href', '/register');

    expect(
      screen.getByText(/redis-backed session authentication with csrf protection/i)
    ).toBeInTheDocument();

    expect(
      screen.getByText(/organization-aware rbac and invite onboarding/i)
    ).toBeInTheDocument();

    expect(
      screen.getByText(/race-condition protection with locks and db constraints/i)
    ).toBeInTheDocument();
  });
});
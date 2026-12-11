// System state: an address that doesn't exist (a mistyped or old link). Says what happened and the way back.
import { useLocation } from 'react-router-dom';
import { Button, EmptyState } from '../../components/ui';
import { homeByRole } from '../../domain/people';
import { useCurrentPerson } from '../../store/session';

export function NotFound() {
  const me = useCurrentPerson();
  const { pathname } = useLocation();
  return (
    <div>
      <EmptyState
        icon="Search"
        title="This page doesn’t exist"
        action={
          <Button to={homeByRole[me.role]} variant="secondary">
            Go to your home page
          </Button>
        }
      >
        Nothing is at <code>{pathname}</code>. The link may be mistyped or out of date.
      </EmptyState>
    </div>
  );
}

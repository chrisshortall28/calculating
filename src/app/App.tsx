import { MantineProvider } from '@mantine/core';
import { ModalsProvider } from '@mantine/modals';
import { Notifications } from '@mantine/notifications';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { CompetitionsPage } from '../features/competitions/CompetitionsPage';
import { CompetitionLayout } from '../features/competitions/CompetitionLayout';
import { EventsTab } from '../features/events/EventsTab';
import { SkatersTab } from '../features/roster/SkatersTab';
import { JudgesTab } from '../features/roster/JudgesTab';
import { DancesTab } from '../features/roster/DancesTab';
import { StatsTab } from '../features/stats/StatsTab';
import { CompetitionSettingsTab } from '../features/competitions/CompetitionSettingsTab';
import { EventPage } from '../features/events/EventPage';
import { HomePage } from '../features/home/HomePage';
import { GuidePage } from '../features/guide/GuidePage';
import { Layout } from './Layout';
import { theme } from './theme';

const router = createBrowserRouter(
  [
    {
      element: <Layout />,
      children: [
        { index: true, element: <HomePage /> },
        { path: 'competitions', element: <CompetitionsPage /> },
        { path: 'guide', element: <GuidePage /> },
        {
          path: 'c/:compId',
          element: <CompetitionLayout />,
          children: [
            { index: true, element: <EventsTab /> },
            { path: 'skaters', element: <SkatersTab /> },
            { path: 'judges', element: <JudgesTab /> },
            { path: 'dances', element: <DancesTab /> },
            { path: 'stats', element: <StatsTab /> },
            { path: 'settings', element: <CompetitionSettingsTab /> },
          ],
        },
        { path: 'c/:compId/e/:eventId/:tab?', element: <EventPage /> },
      ],
    },
  ],
  // Served from a sub-path on GitHub Pages (/calculating/). Keep the trailing slash: links home must be
  // /calculating/, inside the installed app's scope, or Chrome shows its "outside the app" bar.
  { basename: import.meta.env.BASE_URL },
);

export function App() {
  return (
    <MantineProvider theme={theme} defaultColorScheme="auto">
      <ModalsProvider>
        <Notifications position="bottom-right" />
        <RouterProvider router={router} />
      </ModalsProvider>
    </MantineProvider>
  );
}

import { useRoute, type RouteProp } from '@react-navigation/native';

import { Screen } from '@/components/layout/Screen';
import { SearchResultsPanel } from '@/features/rides/SearchResultsPanel';
import type { RootStackParamList } from '@/navigation';

export default function SearchResultsScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'SearchResults'>>();

  return (
    <Screen scroll performanceName="search-results">
      <SearchResultsPanel params={route.params} />
    </Screen>
  );
}

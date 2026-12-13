import { View, Text } from 'react-native';
import type { EventStatus } from '../../lib/events/types';
import { EVENT_STATUS_LABELS, getDerivedEventStatus } from '../../lib/events/types';

interface EventStatusBadgeProps {
    status: EventStatus;
    startTime?: string;
    endTime?: string | null;
}

export function EventStatusBadge({ status, startTime, endTime }: EventStatusBadgeProps) {
    const getStatusStyles = () => {
        switch (status) {
            case "upcoming": return "bg-emerald-500";
            case "past": return "bg-zinc-500";
            case "cancelled": return "bg-red-500";
            default: return "bg-[#334AFF]"; // Primary blue
        }
    };

    const currentStatus = startTime ? getDerivedEventStatus(status, startTime, endTime || null) : status;

    return (
        <View className={`px-2 py-0.5 rounded-md self-start ${getStatusStyles()}`}>
            <Text className="text-white text-[10px] font-black uppercase tracking-widest">
                {EVENT_STATUS_LABELS[currentStatus] || currentStatus}
            </Text>
        </View>
    );
}

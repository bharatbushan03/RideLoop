/**
 * GreenCommute Database typings — keep in sync with supabase/migrations.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type RoleHint = 'driver' | 'rider' | 'both';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected' | 'expired';
export type VerificationProvider = 'manual' | 'hyperverge' | 'onfido' | 'regional';
export type AccountStatus = 'invited' | 'active' | 'suspended' | 'banned';
export type RideStatus = 'active' | 'in_progress' | 'completed' | 'cancelled';
export type RideRequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';
export type PickupStatus =
  | 'scheduled'
  | 'approaching'
  | 'arrived'
  | 'picked_up'
  | 'skipped'
  | 'cancelled';
export type RideDirection = 'to_miet' | 'from_miet';
export type SafetyEventType =
  | 'sos_created'
  | 'sos_dispatch_attempted'
  | 'trip_shared'
  | 'safety_center_opened'
  | 'user_reported'
  | 'user_blocked'
  | 'user_unblocked'
  | 'emergency_contact_added'
  | 'emergency_contact_updated'
  | 'emergency_contact_removed';
export type ReportStatus = 'open' | 'dismissed' | 'actioned';
export type DriverVerificationType =
  'driving_license' | 'vehicle' | 'insurance' | 'background_check';
export type AppRole = 'user' | 'moderator' | 'admin';

export type Organization = {
  id: string;
  name: string;
  status: string;
  transport_hub: string | null;
  transport_hub_lat: number | null;
  transport_hub_lng: number | null;
  config: Json;
  created_at: string;
  updated_at: string;
};

/** @deprecated Use RoleHint */
export type PilotRole = RoleHint;
/** @deprecated Use AccountStatus */
export type ProfileStatus = AccountStatus;

export type Database = {
  public: {
    Tables: {
      organizations: {
        Row: {
          id: string;
          name: string;
          status: string;
          transport_hub: string | null;
          transport_hub_lat: number | null;
          transport_hub_lng: number | null;
          config: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          status?: string;
          transport_hub?: string | null;
          transport_hub_lat?: number | null;
          transport_hub_lng?: number | null;
          config?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          status?: string;
          transport_hub?: string | null;
          transport_hub_lat?: number | null;
          transport_hub_lng?: number | null;
          config?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          phone: string | null;
          email: string | null;
          avatar_url: string | null;
          role_hint: RoleHint;
          verification_status: VerificationStatus;
          rating_avg: number;
          rating_count: number;
          account_status: AccountStatus;
          pilot_cohort: string | null;
          vehicle_make: string | null;
          vehicle_model: string | null;
          vehicle_color: string | null;
          vehicle_plate: string | null;
          native_language: string | null;
          organization_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          phone?: string | null;
          email?: string | null;
          avatar_url?: string | null;
          role_hint?: RoleHint;
          verification_status?: VerificationStatus;
          rating_avg?: number;
          rating_count?: number;
          account_status?: AccountStatus;
          pilot_cohort?: string | null;
          vehicle_make?: string | null;
          vehicle_model?: string | null;
          vehicle_color?: string | null;
          vehicle_plate?: string | null;
          native_language?: string | null;
          organization_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string | null;
          phone?: string | null;
          email?: string | null;
          avatar_url?: string | null;
          role_hint?: RoleHint;
          verification_status?: VerificationStatus;
          rating_avg?: number;
          rating_count?: number;
          account_status?: AccountStatus;
          pilot_cohort?: string | null;
          vehicle_make?: string | null;
          vehicle_model?: string | null;
          vehicle_color?: string | null;
          vehicle_plate?: string | null;
          native_language?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_id_fkey';
            columns: ['id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      rides: {
        Row: {
          id: string;
          driver_id: string;
          organization_id: string | null;
          start_lat: number;
          start_lng: number;
          start_label: string;
          end_lat: number;
          end_lng: number;
          end_label: string;
          departure_time: string;
          seats_available: number;
          price_per_km: number | null;
          is_free: boolean;
          status: RideStatus;
          direction: RideDirection;
          created_at: string;
          updated_at: string;
          cost_per_km: number | null;
          estimated_revenue: number | null;
          vehicle_make: string | null;
          vehicle_model: string | null;
          vehicle_plate: string | null;
          avg_distance_km: number | null;
          efficiency_score: number | null;
          distance_routing_method: 'haversine' | 'directions' | null;
          duration_seconds: number | null;
           rating_multiplier: number | null;
          vehicle_category: string;
           estimated_distance_km: number | null;
           estimated_detour_km: number | null;
           departure_timezone: string | null;
           planned_departure_time: string | null;
           started_at: string | null;
           completed_at: string | null;
        };
        Insert: {
          id?: string;
          driver_id: string;
          organization_id?: string | null;
          start_lat: number;
          start_lng: number;
          start_label: string;
          end_lat: number;
          end_lng: number;
          end_label: string;
          departure_time: string;
          seats_available: number;
          price_per_km?: number | null;
          is_free?: boolean;
          status?: RideStatus;
          direction?: RideDirection;
          created_at?: string;
          updated_at?: string;
          cost_per_km?: number | null;
          estimated_revenue?: number | null;
          vehicle_make?: string | null;
          vehicle_model?: string | null;
          vehicle_plate?: string | null;
          avg_distance_km?: number | null;
          efficiency_score?: number | null;
          distance_routing_method?: 'haversine' | 'directions' | null;
          duration_seconds?: number | null;
           rating_multiplier?: number | null;
          vehicle_category?: string;
           estimated_distance_km?: number | null;
           estimated_detour_km?: number | null;
           departure_timezone?: string | null;
           planned_departure_time?: string | null;
           started_at?: string | null;
           completed_at?: string | null;
        };
        Update: {
          id?: string;
          driver_id?: string;
          organization_id?: string | null;
          start_lat?: number;
          start_lng?: number;
          start_label?: string;
          end_lat?: number;
          end_lng?: number;
          end_label?: string;
          departure_time?: string;
          seats_available?: number;
          price_per_km?: number | null;
          is_free?: boolean;
          status?: RideStatus;
          direction?: RideDirection;
          created_at?: string;
          updated_at?: string;
          cost_per_km?: number | null;
          estimated_revenue?: number | null;
          vehicle_make?: string | null;
          vehicle_model?: string | null;
          vehicle_plate?: string | null;
          avg_distance_km?: number | null;
          efficiency_score?: number | null;
          distance_routing_method?: 'haversine' | 'directions' | null;
          duration_seconds?: number | null;
           rating_multiplier?: number | null;
          vehicle_category?: string;
           estimated_distance_km?: number | null;
           estimated_detour_km?: number | null;
           departure_timezone?: string | null;
           planned_departure_time?: string | null;
           started_at?: string | null;
           completed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'rides_driver_id_fkey';
            columns: ['driver_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      ride_requests: {
        Row: {
          id: string;
          ride_id: string;
           rider_id: string;
           status: RideRequestStatus;
           pickup_label: string | null;
           pickup_lat: number | null;
           pickup_lng: number | null;
           scheduled_pickup_at: string | null;
           created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          ride_id: string;
           rider_id: string;
           status?: RideRequestStatus;
           pickup_label?: string | null;
           pickup_lat?: number | null;
           pickup_lng?: number | null;
           scheduled_pickup_at?: string | null;
           created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          ride_id?: string;
           rider_id?: string;
           status?: RideRequestStatus;
           pickup_label?: string | null;
           pickup_lat?: number | null;
           pickup_lng?: number | null;
           scheduled_pickup_at?: string | null;
           created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ride_requests_ride_id_fkey';
            columns: ['ride_id'];
            isOneToOne: false;
            referencedRelation: 'rides';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ride_requests_rider_id_fkey';
            columns: ['rider_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      ratings: {
        Row: {
          id: string;
          ride_id: string;
          rater_id: string;
          ratee_id: string;
          score: number;
          comment: string | null;
          created_at: string;
          editable_until: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          ride_id: string;
          rater_id: string;
          ratee_id: string;
          score: number;
          comment?: string | null;
          created_at?: string;
          editable_until?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          ride_id?: string;
          rater_id?: string;
          ratee_id?: string;
          score?: number;
          comment?: string | null;
          created_at?: string;
          editable_until?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ratings_ride_id_fkey';
            columns: ['ride_id'];
            isOneToOne: false;
            referencedRelation: 'rides';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ratings_rater_id_fkey';
            columns: ['rater_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ratings_ratee_id_fkey';
            columns: ['ratee_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      rating_reports: {
        Row: {
          id: string;
          rating_id: string;
          reporter_id: string;
          reason: string;
          status: 'open' | 'dismissed' | 'removed';
          created_at: string;
          resolved_at: string | null;
        };
        Insert: {
          id?: string;
          rating_id: string;
          reporter_id: string;
          reason: string;
          status?: 'open' | 'dismissed' | 'removed';
          created_at?: string;
          resolved_at?: string | null;
        };
        Update: {
          id?: string;
          rating_id?: string;
          reporter_id?: string;
          reason?: string;
          status?: 'open' | 'dismissed' | 'removed';
          created_at?: string;
          resolved_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'rating_reports_rating_id_fkey';
            columns: ['rating_id'];
            isOneToOne: false;
            referencedRelation: 'ratings';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rating_reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      blocks: {
        Row: {
          blocker_id: string;
          blocked_id: string;
          created_at: string;
        };
        Insert: {
          blocker_id: string;
          blocked_id: string;
          created_at?: string;
        };
        Update: {
          blocker_id?: string;
          blocked_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'blocks_blocker_id_fkey';
            columns: ['blocker_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'blocks_blocked_id_fkey';
            columns: ['blocked_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      emergency_contacts: {
        Row: {
          id: string;
          user_id: string;
          full_name: string;
          phone: string;
          relationship: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          full_name: string;
          phone: string;
          relationship?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          full_name?: string;
          phone?: string;
          relationship?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'emergency_contacts_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reports: {
        Row: {
          id: string;
          reporter_id: string;
          reported_user_id: string;
          ride_id: string | null;
          reason: string;
          details: string | null;
          status: ReportStatus;
          resolved_by: string | null;
          created_at: string;
          resolved_at: string | null;
        };
        Insert: {
          id?: string;
          reporter_id: string;
          reported_user_id: string;
          ride_id?: string | null;
          reason: string;
          details?: string | null;
          status?: ReportStatus;
          resolved_by?: string | null;
          created_at?: string;
          resolved_at?: string | null;
        };
        Update: {
          id?: string;
          reporter_id?: string;
          reported_user_id?: string;
          ride_id?: string | null;
          reason?: string;
          details?: string | null;
          status?: ReportStatus;
          resolved_by?: string | null;
          created_at?: string;
          resolved_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_reported_user_id_fkey';
            columns: ['reported_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_ride_id_fkey';
            columns: ['ride_id'];
            isOneToOne: false;
            referencedRelation: 'rides';
            referencedColumns: ['id'];
          },
        ];
      };
      safety_events: {
        Row: {
          id: string;
          user_id: string;
          event_type: SafetyEventType;
          ride_id: string | null;
          target_user_id: string | null;
          metadata: Json;
          reviewed_at: string | null;
          reviewed_by: string | null;
          review_notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          event_type: SafetyEventType;
          ride_id?: string | null;
          target_user_id?: string | null;
          metadata?: Json;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          review_notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          event_type?: SafetyEventType;
          ride_id?: string | null;
          target_user_id?: string | null;
          metadata?: Json;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          review_notes?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'safety_events_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'safety_events_ride_id_fkey';
            columns: ['ride_id'];
            isOneToOne: false;
            referencedRelation: 'rides';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'safety_events_target_user_id_fkey';
            columns: ['target_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      identity_verifications: {
        Row: {
          id: string;
          user_id: string;
          provider: VerificationProvider;
          status: VerificationStatus;
          provider_session_id: string | null;
          provider_result_ref: string | null;
          expires_at: string | null;
          submitted_at: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          review_notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          provider?: VerificationProvider;
          status?: VerificationStatus;
          provider_session_id?: string | null;
          provider_result_ref?: string | null;
          expires_at?: string | null;
          submitted_at?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          review_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          provider?: VerificationProvider;
          status?: VerificationStatus;
          provider_session_id?: string | null;
          provider_result_ref?: string | null;
          expires_at?: string | null;
          submitted_at?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          review_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'identity_verifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      announcements: {
        Row: {
          id: string;
          organization_id: string | null;
          title: string;
          body: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id?: string | null;
          title: string;
          body: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string | null;
          title?: string;
          body?: string;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      pilot_config: {
        Row: {
          key: string;
          value: Json;
          updated_at: string;
        };
        Insert: {
          key: string;
          value: Json;
          updated_at?: string;
        };
        Update: {
          key?: string;
          value?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      driver_verifications: {
        Row: {
          id: string;
          user_id: string;
          verification_type: DriverVerificationType;
          status: VerificationStatus;
          provider: VerificationProvider;
          provider_session_id: string | null;
          is_dev_mock: boolean;
          notes: string | null;
          verified_at: string | null;
          expires_at: string | null;
          reviewed_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          verification_type: DriverVerificationType;
          status?: VerificationStatus;
          provider?: VerificationProvider;
          provider_session_id?: string | null;
          is_dev_mock?: boolean;
          notes?: string | null;
          verified_at?: string | null;
          expires_at?: string | null;
          reviewed_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          verification_type?: DriverVerificationType;
          status?: VerificationStatus;
          provider?: VerificationProvider;
          provider_session_id?: string | null;
          is_dev_mock?: boolean;
          notes?: string | null;
          verified_at?: string | null;
          expires_at?: string | null;
          reviewed_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'driver_verifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      user_vehicles: {
        Row: {
          id: string;
          user_id: string;
          make: string;
          model: string;
          year: string | null;
          color: string | null;
          category: '2_wheeler' | '4_wheeler';
          plate_number: string;
          verification_status: VerificationStatus;
          document_url: string | null;
          document_url_back: string | null;
          verified_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          make: string;
          model: string;
          year?: string | null;
          color?: string | null;
          category?: '2_wheeler' | '4_wheeler';
          plate_number: string;
          verification_status?: VerificationStatus;
          document_url?: string | null;
          document_url_back?: string | null;
          verified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          make?: string;
          model?: string;
          year?: string | null;
          color?: string | null;
          category?: '2_wheeler' | '4_wheeler';
          plate_number?: string;
          verification_status?: VerificationStatus;
          document_url?: string | null;
          document_url_back?: string | null;
          verified_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_vehicles_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      app_notifications: {
        Row: {
          id: string;
          user_id: string;
          type:
            | 'request_received'
            | 'request_accepted'
            | 'request_rejected'
            | 'request_cancelled'
             | 'ride_cancelled'
             | 'ride_reminder'
             | 'pickup_reminder'
             | 'pickup_final_reminder'
             | 'pickup_time_reached'
             | 'driver_approaching'
             | 'driver_arrived'
             | 'ride_started'
             | 'destination_approaching'
              | 'ride_completed'
             | 'rating_reminder'
             | 'achievement_earned'
             | 'safe_arrival_pending'
             | 'safe_arrival_confirmed';
          title: string;
          body: string;
          ride_id: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          type:
            | 'request_received'
            | 'request_accepted'
            | 'request_rejected'
            | 'request_cancelled'
             | 'ride_cancelled'
             | 'ride_reminder'
             | 'pickup_reminder'
             | 'pickup_final_reminder'
             | 'pickup_time_reached'
             | 'driver_approaching'
             | 'driver_arrived'
             | 'ride_started'
             | 'destination_approaching'
              | 'ride_completed'
             | 'rating_reminder'
             | 'achievement_earned'
             | 'safe_arrival_pending'
             | 'safe_arrival_confirmed';
          title: string;
          body: string;
          ride_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          type?:
            | 'request_received'
            | 'request_accepted'
            | 'request_rejected'
            | 'request_cancelled'
             | 'ride_cancelled'
             | 'ride_reminder'
             | 'pickup_reminder'
             | 'pickup_final_reminder'
             | 'pickup_time_reached'
             | 'driver_approaching'
             | 'driver_arrived'
             | 'ride_started'
             | 'destination_approaching'
              | 'ride_completed'
             | 'rating_reminder'
             | 'achievement_earned'
             | 'safe_arrival_pending'
             | 'safe_arrival_confirmed';
          title?: string;
          body?: string;
          ride_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'app_notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'app_notifications_ride_id_fkey';
            columns: ['ride_id'];
            isOneToOne: false;
            referencedRelation: 'rides';
            referencedColumns: ['id'];
          },
        ];
      };
      pilot_admins: {
        Row: {
          user_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          user_id: string;
          role: AppRole;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          role?: AppRole;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          role?: AppRole;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_roles_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      admin_audit_logs: {
        Row: {
          id: string;
          actor_id: string;
          action: string;
          target_type: string;
          target_id: string;
          changes: Json;
          reason: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id: string;
          action: string;
          target_type: string;
          target_id: string;
          changes?: Json;
          reason?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          actor_id?: string;
          action?: string;
          target_type?: string;
          target_id?: string;
          changes?: Json;
          reason?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'admin_audit_logs_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      notification_preferences: {
        Row: {
          user_id: string;
          ride_requests: boolean;
          request_updates: boolean;
          ride_cancellations: boolean;
          ride_reminders: boolean;
          ride_completions: boolean;
          ratings: boolean;
          achievements: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          ride_requests?: boolean;
          request_updates?: boolean;
          ride_cancellations?: boolean;
          ride_reminders?: boolean;
          ride_completions?: boolean;
          ratings?: boolean;
          achievements?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          ride_requests?: boolean;
          request_updates?: boolean;
          ride_cancellations?: boolean;
          ride_reminders?: boolean;
          ride_completions?: boolean;
          ratings?: boolean;
          achievements?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notification_preferences_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      push_tokens: {
        Row: {
          id: string;
          user_id: string;
          token: string;
          platform: 'ios' | 'android';
          created_at: string;
          updated_at: string;
          revoked_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          token: string;
          platform: 'ios' | 'android';
          created_at?: string;
          updated_at?: string;
          revoked_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          token?: string;
          platform?: 'ios' | 'android';
          created_at?: string;
          updated_at?: string;
          revoked_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'push_tokens_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      push_queue: {
        Row: {
          id: string;
          user_id: string;
          token: string;
          platform: 'ios' | 'android';
          title: string;
          body: string;
          data: Record<string, unknown>;
          created_at: string;
          sent_at: string | null;
          attempts: number;
          last_error: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          token: string;
          platform: 'ios' | 'android';
          title: string;
          body: string;
          data?: Record<string, unknown>;
          created_at?: string;
          sent_at?: string | null;
          attempts?: number;
          last_error?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          token?: string;
          platform?: 'ios' | 'android';
          title?: string;
          body?: string;
          data?: Record<string, unknown>;
          created_at?: string;
          sent_at?: string | null;
          attempts?: number;
          last_error?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'push_queue_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      analytics_events: {
        Row: {
          id: number;
          event_name: string;
          user_id: string | null;
          properties: Json;
          created_at: string;
        };
        Insert: {
          id?: never;
          event_name: string;
          user_id?: string | null;
          properties?: Json;
          created_at?: string;
        };
        Update: {
          id?: never;
          event_name?: string;
          user_id?: string | null;
          properties?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'analytics_events_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      road_potholes: {
        Row: {
          id: string;
          ride_id: string;
          detected_by: string;
          latitude: number;
          longitude: number;
          heading_deg: number | null;
          confidence: number;
          frame_x: number;
          frame_y: number;
          frame_width: number;
          frame_height: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          ride_id: string;
          detected_by: string;
          latitude: number;
          longitude: number;
          heading_deg?: number | null;
          confidence: number;
          frame_x: number;
          frame_y: number;
          frame_width: number;
          frame_height: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          ride_id?: string;
          detected_by?: string;
          latitude?: number;
          longitude?: number;
          heading_deg?: number | null;
          confidence?: number;
          frame_x?: number;
          frame_y?: number;
          frame_width?: number;
          frame_height?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'road_potholes_ride_id_fkey';
            columns: ['ride_id'];
            isOneToOne: false;
            referencedRelation: 'rides';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'road_potholes_detected_by_fkey';
            columns: ['detected_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      public_profiles: {
        Row: {
          id: string | null;
          full_name: string | null;
          avatar_url: string | null;
          role_hint: RoleHint | null;
          rating_avg: number | null;
          rating_count: number | null;
          identity_verified: boolean | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      complete_pilot_profile: {
        Args: {
          p_full_name: string;
          p_phone?: string | null;
          p_email?: string | null;
          p_avatar_url?: string | null;
          p_role_hint?: RoleHint;
        };
        Returns: Profile;
      };
      is_ride_driver: {
        Args: { p_ride_id: string };
        Returns: boolean;
      };
      is_active_account: {
        Args: { p_user_id?: string };
        Returns: boolean;
      };
      get_own_verification_status: {
        Args: Record<string, never>;
        Returns: {
          verification_id: string;
          status: VerificationStatus;
          provider: VerificationProvider;
          submitted_at: string;
          reviewed_at: string | null;
          expires_at: string | null;
          is_government_id_verified: boolean;
        }[];
      };
      start_identity_verification: {
        Args: { p_provider?: VerificationProvider };
        Returns: Database['public']['Tables']['identity_verifications']['Row'];
      };
      admin_review_verification: {
        Args: {
          p_verification_id: string;
          p_decision: VerificationStatus;
          p_review_notes?: string | null;
        };
        Returns: Database['public']['Tables']['identity_verifications']['Row'];
      };
      admin_list_pending_verifications: {
        Args: Record<string, never>;
        Returns: {
          verification_id: string;
          user_id: string;
          full_name: string | null;
          email: string | null;
          provider: VerificationProvider;
          submitted_at: string;
          expires_at: string | null;
        }[];
      };
      is_pilot_admin: {
        Args: { p_user_id?: string };
        Returns: boolean;
      };
      search_rides: {
        Args: {
          p_start_lat: number;
          p_start_lng: number;
          p_end_lat: number;
          p_end_lng: number;
          p_start_radius_km?: number;
          p_end_radius_km?: number;
          p_departure_from?: string;
          p_departure_to?: string | null;
          p_verified_driver_only?: boolean;
          p_sort?: string;
          p_direction?: RideDirection | null;
          p_organization_filter?: boolean;
        };
        Returns: {
          id: string;
          driver_id: string;
          organization_id: string;
          start_lat: number;
          start_lng: number;
          start_label: string;
          end_lat: number;
          end_lng: number;
          end_label: string;
          departure_time: string;
          seats_available: number;
          price_per_km: number | null;
          is_free: boolean;
          status: RideStatus;
          direction: RideDirection;
          created_at: string;
          updated_at: string;
          match_start_km: number | null;
          match_end_km: number | null;
          match_score: number | null;
          cost_per_km: number | null;
          estimated_revenue: number | null;
          vehicle_make: string | null;
          vehicle_model: string | null;
          vehicle_plate: string | null;
          avg_distance_km: number | null;
          efficiency_score: number | null;
          distance_routing_method: string | null;
          duration_seconds: number | null;
          rating_multiplier: number | null;
        }[];
      };
      request_ride: {
        Args: { p_ride_id: string };
        Returns: Database['public']['Tables']['ride_requests']['Row'];
      };
      respond_ride_request: {
        Args: { p_request_id: string; p_decision: 'accepted' | 'rejected' };
        Returns: Database['public']['Tables']['ride_requests']['Row'];
      };
      complete_ride: {
        Args: { p_ride_id: string };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      start_ride: {
        Args: { p_ride_id: string };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      notify_upcoming_ride_reminders: {
        Args: Record<string, never>;
        Returns: number;
      };
      set_notification_preferences: {
        Args: {
          p_ride_requests?: boolean;
          p_request_updates?: boolean;
          p_ride_cancellations?: boolean;
          p_ride_reminders?: boolean;
          p_ride_completions?: boolean;
           p_ratings?: boolean;
           p_achievements?: boolean;
        };
        Returns: Database['public']['Tables']['notification_preferences']['Row'];
      };
      register_push_token: {
        Args: { p_token: string; p_platform: 'ios' | 'android' };
        Returns: Database['public']['Tables']['push_tokens']['Row'];
      };
      unregister_push_token: {
        Args: { p_token: string };
        Returns: undefined;
      };
      cancel_ride_request: {
        Args: { p_request_id: string };
        Returns: Database['public']['Tables']['ride_requests']['Row'];
      };
      cancel_ride: {
        Args: { p_ride_id: string };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      reveal_ride_contact: {
        Args: { p_ride_id: string; p_rider_id?: string | null };
        Returns: {
          full_name: string | null;
          phone: string | null;
          email: string | null;
        }[];
      };
      submit_rating: {
        Args: {
          p_ride_id: string;
          p_ratee_id: string;
          p_score: number;
          p_comment?: string | null;
        };
        Returns: Database['public']['Tables']['ratings']['Row'];
      };
      update_rating: {
        Args: { p_rating_id: string; p_score: number; p_comment?: string | null };
        Returns: Database['public']['Tables']['ratings']['Row'];
      };
      report_rating: {
        Args: { p_rating_id: string; p_reason: string };
        Returns: Database['public']['Tables']['rating_reports']['Row'];
      };
      resolve_rating_report: {
        Args: { p_report_id: string; p_status: 'dismissed' | 'removed' };
        Returns: Database['public']['Tables']['rating_reports']['Row'];
      };
      get_public_ratings: {
        Args: { p_user_id: string; p_limit?: number };
        Returns: {
          rating_id: string;
          rater_name: string | null;
          score: number;
          comment: string | null;
          created_at: string;
        }[];
      };
      block_user: {
        Args: { p_user_id: string };
        Returns: undefined;
      };
      unblock_user: {
        Args: { p_user_id: string };
        Returns: undefined;
      };
      is_blocked: {
        Args: { p_user_a: string; p_user_b: string };
        Returns: boolean;
      };
      create_sos_event: {
        Args: { p_ride_id?: string | null };
        Returns: {
          event_id: string;
          status: string;
          contacts_configured: number;
          contacts_notified: number;
        }[];
      };
      log_safety_event: {
        Args: { p_event_type: string; p_ride_id?: string | null; p_metadata?: Json };
        Returns: string;
      };
      report_user: {
        Args: {
          p_user_id: string;
          p_reason: string;
          p_details?: string | null;
          p_ride_id?: string | null;
        };
        Returns: Database['public']['Tables']['reports']['Row'];
      };
      reveal_ride_vehicle: {
        Args: { p_ride_id: string };
        Returns: {
          vehicle_make: string | null;
          vehicle_model: string | null;
          vehicle_color: string | null;
          vehicle_plate: string | null;
        }[];
      };
      pilot_config_bool: {
        Args: { p_key: string; p_default?: boolean };
        Returns: boolean;
      };
      driver_verification_required: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      driver_verification_complete: {
        Args: { p_user_id?: string };
        Returns: boolean;
      };
      get_driver_verification_items: {
        Args: Record<string, never>;
        Returns: {
          verification_type: DriverVerificationType;
          status: VerificationStatus;
          provider: VerificationProvider;
          provider_session_id: string | null;
          is_dev_mock: boolean;
          notes: string | null;
          verified_at: string | null;
          expires_at: string | null;
        }[];
      };
      dev_mark_driver_verification: {
        Args: {
          p_verification_type: DriverVerificationType;
          p_status: VerificationStatus;
        };
        Returns: Database['public']['Tables']['driver_verifications']['Row'] | null;
      };
      admin_set_driver_verification: {
        Args: {
          p_user_id: string;
          p_verification_type: DriverVerificationType;
          p_status: VerificationStatus;
          p_notes?: string | null;
          p_expires_at?: string | null;
        };
        Returns: Database['public']['Tables']['driver_verifications']['Row'] | null;
      };
      admin_set_pilot_config: {
        Args: { p_key: string; p_value: Json };
        Returns: Database['public']['Tables']['pilot_config']['Row'];
      };
      user_role: {
        Args: { p_user_id?: string };
        Returns: AppRole;
      };
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_moderator: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      admin_list_users: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          full_name: string | null;
          email: string | null;
          phone: string | null;
          role_hint: RoleHint | null;
          account_status: AccountStatus;
          verification_status: VerificationStatus;
          driver_verification_complete: boolean;
          role: AppRole;
        }[];
      };
      admin_list_rides: {
        Args: Record<string, never>;
        Returns: {
          ride_id: string;
          driver_id: string;
          driver_name: string | null;
          start_label: string;
          end_label: string;
          departure_time: string;
          seats_available: number;
          price_per_km: number | null;
          is_free: boolean;
          status: RideStatus;
          accepted_count: number;
          created_at: string;
        }[];
      };
      admin_list_ride_requests: {
        Args: Record<string, never>;
        Returns: {
          request_id: string;
          ride_id: string;
          rider_id: string;
          rider_name: string | null;
          driver_name: string | null;
          route: string;
          status: RideRequestStatus;
          created_at: string;
        }[];
      };
      admin_list_reports: {
        Args: Record<string, never>;
        Returns: {
          report_id: string;
          reporter_name: string | null;
          reported_user_name: string | null;
          ride_id: string | null;
          reason: string;
          details: string | null;
          status: ReportStatus;
          resolved_by_name: string | null;
          resolved_at: string | null;
          created_at: string;
        }[];
      };
      admin_list_rating_reports: {
        Args: Record<string, never>;
        Returns: {
          report_id: string;
          rating_id: string;
          reporter_name: string | null;
          ratee_name: string | null;
          score: number;
          comment: string | null;
          reason: string;
          status: string;
          resolved_at: string | null;
          created_at: string;
        }[];
      };
      admin_list_safety_events: {
        Args: Record<string, never>;
        Returns: {
          event_id: string;
          user_name: string | null;
          event_type: SafetyEventType;
          ride_id: string | null;
          target_user_name: string | null;
          metadata: Json;
          reviewed_at: string | null;
          reviewed_by_name: string | null;
          review_notes: string | null;
          created_at: string;
        }[];
      };
      admin_list_audit_logs: {
        Args: Record<string, never>;
        Returns: {
          log_id: string;
          actor_name: string | null;
          action: string;
          target_type: string;
          target_id: string;
          changes: Json;
          reason: string | null;
          created_at: string;
        }[];
      };
      admin_list_driver_verifications: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          full_name: string | null;
          email: string | null;
          verification_type: DriverVerificationType;
          status: VerificationStatus;
          is_dev_mock: boolean;
          notes: string | null;
          verified_at: string | null;
          expires_at: string | null;
        }[];
      };
      admin_pilot_analytics: {
        Args: {
          p_from?: string | null;
          p_to?: string | null;
        };
        Returns: Json;
      };
      admin_set_user_role: {
        Args: { p_user_id: string; p_role: AppRole };
        Returns: Database['public']['Tables']['user_roles']['Row'];
      };
      admin_suspend_user: {
        Args: { p_user_id: string; p_reason?: string | null };
        Returns: Database['public']['Tables']['profiles']['Row'];
      };
      admin_reactivate_user: {
        Args: { p_user_id: string; p_reason?: string | null };
        Returns: Database['public']['Tables']['profiles']['Row'];
      };
      admin_deactivate_ride: {
        Args: { p_ride_id: string; p_reason?: string | null };
        Returns: Database['public']['Tables']['rides']['Row'];
      };
      admin_resolve_report: {
        Args: { p_report_id: string; p_status: ReportStatus; p_reason?: string | null };
        Returns: Database['public']['Tables']['reports']['Row'];
      };
      admin_acknowledge_safety_event: {
        Args: { p_event_id: string; p_reason?: string | null };
        Returns: Database['public']['Tables']['safety_events']['Row'];
      };
    };
    Enums: {
      role_hint: RoleHint;
      verification_status: VerificationStatus;
      verification_provider: VerificationProvider;
      account_status: AccountStatus;
      ride_status: RideStatus;
      ride_request_status: RideRequestStatus;
      safety_event_type: SafetyEventType;
      report_status: ReportStatus;
      driver_verification_type: DriverVerificationType;
      app_roles: AppRole;
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type PublicProfile = Database['public']['Views']['public_profiles']['Row'];
export type Ride = Database['public']['Tables']['rides']['Row'];
export type RideRequest = Database['public']['Tables']['ride_requests']['Row'];
export type Rating = Database['public']['Tables']['ratings']['Row'];
export type RatingReport = Database['public']['Tables']['rating_reports']['Row'];
export type IdentityVerification = Database['public']['Tables']['identity_verifications']['Row'];
export type PilotAdmin = Database['public']['Tables']['pilot_admins']['Row'];
export type AppNotification = Database['public']['Tables']['app_notifications']['Row'];
export type NotificationPreferences =
  Database['public']['Tables']['notification_preferences']['Row'];
export type PushToken = Database['public']['Tables']['push_tokens']['Row'];
export type PushQueueRow = Database['public']['Tables']['push_queue']['Row'];
export type EmergencyContactRow = Database['public']['Tables']['emergency_contacts']['Row'];
export type BlockRow = Database['public']['Tables']['blocks']['Row'];
export type ReportRow = Database['public']['Tables']['reports']['Row'];
export type SafetyEventRow = Database['public']['Tables']['safety_events']['Row'];
export type RoadPothole = Database['public']['Tables']['road_potholes']['Row'];
export type DriverVerification = Database['public']['Tables']['driver_verifications']['Row'];
export type PilotConfigRow = Database['public']['Tables']['pilot_config']['Row'];
export type UserRoleRow = Database['public']['Tables']['user_roles']['Row'];
export type AdminAuditLogRow = Database['public']['Tables']['admin_audit_logs']['Row'];
export type SearchRideRow = Database['public']['Functions']['search_rides']['Returns'][number];

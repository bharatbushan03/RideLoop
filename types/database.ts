/**
 * RideLoop Database typings — keep in sync with supabase/migrations.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type RoleHint = 'driver' | 'rider' | 'both';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';
export type AccountStatus = 'invited' | 'active' | 'suspended' | 'banned';
export type RideStatus = 'active' | 'completed' | 'cancelled';
export type RideRequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

/** @deprecated Use RoleHint */
export type PilotRole = RoleHint;
/** @deprecated Use AccountStatus */
export type ProfileStatus = AccountStatus;

export type Database = {
  public: {
    Tables: {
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
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          driver_id: string;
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
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          driver_id?: string;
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
          created_at?: string;
          updated_at?: string;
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
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          ride_id: string;
          rider_id: string;
          status?: RideRequestStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          ride_id?: string;
          rider_id?: string;
          status?: RideRequestStatus;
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
        };
        Insert: {
          id?: string;
          ride_id: string;
          rater_id: string;
          ratee_id: string;
          score: number;
          comment?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          ride_id?: string;
          rater_id?: string;
          ratee_id?: string;
          score?: number;
          comment?: string | null;
          created_at?: string;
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
        };
        Relationships: [];
      };
    };
    Functions: {
      is_ride_driver: {
        Args: { p_ride_id: string };
        Returns: boolean;
      };
      is_active_account: {
        Args: { p_user_id?: string };
        Returns: boolean;
      };
    };
    Enums: {
      role_hint: RoleHint;
      verification_status: VerificationStatus;
      account_status: AccountStatus;
      ride_status: RideStatus;
      ride_request_status: RideRequestStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type PublicProfile = Database['public']['Views']['public_profiles']['Row'];
export type Ride = Database['public']['Tables']['rides']['Row'];
export type RideRequest = Database['public']['Tables']['ride_requests']['Row'];
export type Rating = Database['public']['Tables']['ratings']['Row'];

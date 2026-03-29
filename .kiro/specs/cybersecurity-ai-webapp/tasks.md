# Implementation Plan: Cybersecurity AI Web Application

## Overview

This implementation plan breaks down the full-stack cybersecurity AI web application into discrete coding tasks. The application consists of a React.js frontend, FastAPI backend, and AI model integration for fraud detection, phishing detection, and malware detection. Tasks are organized to build incrementally, with testing sub-tasks marked as optional for faster MVP delivery.

## Tasks

- [x] 1. Backend project setup and AI model integration
  - [x] 1.1 Initialize FastAPI project structure
    - Create directory structure: `backend/app/`, `backend/app/routers/`, `backend/app/services/`, `backend/app/models/`
    - Set up `main.py` with FastAPI app initialization, CORS middleware, and health check endpoint
    - Create `requirements.txt` with dependencies: fastapi, uvicorn, pandas, scikit-learn, xgboost, transformers, python-multipart, pydantic
    - _Requirements: 6.1, 6.2, 17.9_
  
  - [x] 1.2 Implement AI model loading service
    - Create `backend/app/services/model_loader.py` to load Random Forest, XGBoost, Logistic Regression, and DistilBERT models
    - Implement singleton pattern for model instances to load once at startup
    - Add error handling for missing model files with descriptive logging
    - _Requirements: 8.1, 8.2_
  
  - [ ]* 1.3 Write unit tests for model loader
    - Test model loading success and failure scenarios
    - Verify singleton pattern prevents duplicate loading
    - _Requirements: 20.4, 20.6_

- [x] 2. Backend validation and preprocessing services
  - [x] 2.1 Create input validation service
    - Create `backend/app/services/validation.py` with Pydantic schemas for CSV, URL, and text inputs
    - Implement file type validation using magic bytes for CSV uploads
    - Implement URL format validation with SSRF protection (block private IP ranges)
    - Implement text sanitization to remove SQL injection patterns
    - _Requirements: 1.6, 1.7, 2.6, 3.5, 17.1, 17.2, 17.3_
  
  - [x] 2.2 Create data preprocessing service
    - Create `backend/app/services/preprocessing.py` with functions for CSV, URL, and text preprocessing
    - Implement CSV preprocessing: handle missing values with median imputation, encode categorical columns, apply StandardScaler
    - Implement URL feature extraction: URL length, number of dots, presence of IP address, special characters count
    - Implement text preprocessing: lowercase conversion, special character removal, TF-IDF vectorization setup
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_
  
  - [ ]* 2.3 Write unit tests for validation and preprocessing
    - Test validation edge cases (invalid formats, malicious inputs, size limits)
    - Test preprocessing functions with sample data
    - _Requirements: 20.4, 20.6_

- [x] 3. Backend prediction service and caching
  - [x] 3.1 Implement prediction service
    - Create `backend/app/services/prediction.py` with model selection logic based on input type
    - Implement prediction execution for CSV (Random Forest/XGBoost), URL (Random Forest), text (Logistic Regression/DistilBERT)
    - Implement postprocessing: convert predictions to human-readable labels, calculate confidence scores, flag uncertain predictions (<0.6)
    - Calculate summary statistics: total fraud count, fraud percentage, top 10 highest risk items
    - _Requirements: 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 9.6, 9.7, 9.8, 9.9_
  
  - [x] 3.2 Implement prediction caching
    - Add in-memory cache (dict or Redis) for identical inputs with 1-hour TTL
    - Implement cache key generation from input hash
    - _Requirements: 8.10_
  
  - [ ]* 3.3 Write unit tests for prediction service
    - Test model selection logic for different input types
    - Test prediction accuracy against known test cases
    - Test caching behavior (cache hit, cache miss, expiration)
    - _Requirements: 20.4, 20.7, 20.8_

- [x] 4. Backend API endpoints - POST methods
  - [x] 4.1 Implement CSV upload endpoint
    - Create `backend/app/routers/upload.py` with POST /api/upload endpoint
    - Accept multipart/form-data with CSV file, validate file size (max 10MB), parse to DataFrame
    - Call validation service to check required columns, call prediction service for batch predictions
    - Return JSON with predictions, confidence scores, and summary statistics
    - _Requirements: 1.3, 1.4, 1.5, 1.8, 1.9, 1.10, 6.2, 17.5_
  
  - [x] 4.2 Implement URL prediction endpoint
    - Create `backend/app/routers/predict.py` with POST /api/predict/url endpoint
    - Accept JSON payload with URL string, validate URL format
    - Call preprocessing service for feature extraction, call prediction service
    - Return JSON with prediction, confidence score, and risk indicators
    - _Requirements: 2.5, 2.6, 2.7, 2.8, 2.9, 6.3_
  
  - [x] 4.3 Implement text prediction endpoint
    - Add POST /api/predict/text endpoint to `backend/app/routers/predict.py`
    - Accept JSON payload with text content and type (sms/email)
    - Call preprocessing service for text cleaning, call prediction service
    - Return JSON with prediction, confidence score, and highlighted suspicious keywords
    - _Requirements: 3.4, 3.5, 3.6, 3.7, 3.8, 6.4_
  
  - [ ]* 4.4 Write integration tests for POST endpoints
    - Test CSV upload with valid and invalid files
    - Test URL prediction with legitimate and phishing URLs
    - Test text prediction with legitimate and phishing messages
    - _Requirements: 20.5_

- [x] 5. Backend API endpoints - GET and DELETE methods
  - [x] 5.1 Implement prediction history storage
    - Create `backend/app/models/prediction.py` with Pydantic model for prediction records
    - Implement file-based storage (JSON) or SQLite database for prediction history
    - Store prediction metadata: timestamp, input type, model used, result summary
    - _Requirements: 14.1_
  
  - [x] 5.2 Implement GET endpoints for prediction history
    - Add GET /api/predictions endpoint with pagination (20 items per page)
    - Add GET /api/predictions/{id} endpoint for specific prediction details
    - Implement search and filter by date or result type
    - Limit history to last 100 records per user
    - _Requirements: 6.5, 6.6, 14.2, 14.3, 14.4, 14.8, 14.9, 14.10_
  
  - [x] 5.3 Implement DELETE endpoint for predictions
    - Add DELETE /api/predictions/{id} endpoint to remove prediction records
    - Return 204 status on successful deletion, 404 if not found
    - _Requirements: 6.7, 14.5, 14.6_
  
  - [ ]* 5.4 Write integration tests for GET and DELETE endpoints
    - Test pagination and filtering
    - Test deletion success and error cases
    - _Requirements: 20.5_

- [x] 6. Backend error handling and API documentation
  - [x] 6.1 Implement comprehensive error handling
    - Add try-catch blocks around all AI model execution code
    - Return appropriate HTTP status codes: 400 (validation), 404 (not found), 413 (file too large), 422 (unprocessable), 500 (server error), 503 (model unavailable)
    - Implement structured logging with timestamp, endpoint, and error details
    - Add request timeout handling (30 seconds)
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.9, 7.10_
  
  - [x] 6.2 Implement rate limiting and security
    - Add rate limiting middleware: 100 requests per minute per IP
    - Return 429 status with retry-after header when limit exceeded
    - Validate all request payloads against Pydantic schemas
    - _Requirements: 6.9, 17.6, 17.7, 17.8_
  
  - [x] 6.3 Configure API documentation
    - Verify FastAPI auto-generates OpenAPI docs at /docs (Swagger UI) and /redoc (ReDoc)
    - Add docstrings to all endpoints with request/response examples
    - Document error responses with status codes
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.10_
  
  - [ ]* 6.4 Write tests for error handling
    - Test all error scenarios (invalid input, model failure, timeout, rate limiting)
    - Verify correct status codes and error messages
    - _Requirements: 20.6_

- [x] 7. Checkpoint - Backend complete, verify all tests pass
  - Ensure all backend tests pass, verify API documentation is accessible at /docs
  - Test all endpoints manually using Swagger UI or Postman
  - Ask the user if questions arise before proceeding to frontend

- [x] 8. Frontend project setup and routing
  - [x] 8.1 Initialize React project with Vite
    - Run `npm create vite@latest frontend -- --template react`
    - Install dependencies: `react-router-dom`, `axios`, `chart.js`, `react-chartjs-2`, `tailwindcss`
    - Configure Tailwind CSS with `npx tailwindcss init -p`
    - _Requirements: 5.1_
  
  - [x] 8.2 Set up routing and navigation
    - Create `src/App.jsx` with React Router setup
    - Define routes: `/` (home), `/upload` (CSV upload), `/url` (URL prediction), `/text` (text prediction), `/history` (prediction history)
    - Create `src/components/Navigation.jsx` with responsive navbar (desktop sidebar, tablet collapsible, mobile hamburger)
    - _Requirements: 5.2, 5.3, 5.4_
  
  - [x] 8.3 Create API client service
    - Create `src/services/api.js` with Axios instance
    - Configure base URL, timeout (30s), and interceptors for error handling
    - Implement methods for all backend endpoints: uploadCSV, predictURL, predictText, getPredictions, deletePrediction
    - _Requirements: 7.8, 11.9_
  
  - [ ]* 8.4 Write unit tests for API client
    - Test API methods with mocked responses
    - Test error handling and retry logic
    - _Requirements: 20.2_

- [x] 9. Frontend input forms with validation
  - [x] 9.1 Create CSV upload form component
    - Create `src/components/CSVUploadForm.jsx` with file input and metadata display
    - Implement client-side validation: file extension (.csv), file size (max 10MB)
    - Display file metadata: name, size, row count preview
    - Show loading indicator during upload, display success/error messages
    - _Requirements: 1.1, 1.2, 13.6, 13.9_
  
  - [x] 9.2 Create URL input form component
    - Create `src/components/URLInputForm.jsx` with text input for URL
    - Implement real-time format validation using regex (http/https protocol)
    - Display inline error messages for invalid format, enable submit button only when valid
    - Show loading indicator during prediction
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 13.2, 13.5, 13.9_
  
  - [x] 9.3 Create text input form component
    - Create `src/components/TextInputForm.jsx` with textarea for SMS/Email content
    - Implement character count display (minimum 10 characters)
    - Disable submit button when character count < 10
    - Add radio buttons or dropdown to select type (sms/email)
    - _Requirements: 3.1, 3.2, 3.3, 13.1, 13.3, 13.9_
  
  - [x] 9.4 Implement form validation feedback
    - Add inline error messages (red text) below fields on blur event
    - Add success indicators (green checkmark) for valid fields
    - Display user-friendly error messages from backend in toast notifications
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.7, 13.8, 13.10_
  
  - [ ]* 9.5 Write unit tests for form components
    - Test validation logic for all input types
    - Test form submission and error handling
    - _Requirements: 20.1_

- [x] 10. Frontend visualization components
  - [x] 10.1 Create bar chart component for fraud distribution
    - Create `src/components/charts/BarChart.jsx` using Chart.js
    - Display fraud vs legitimate distribution from prediction results
    - Implement hover tooltips with detailed information
    - Make chart responsive across desktop, tablet, mobile
    - _Requirements: 4.1, 4.2, 4.5, 4.8_
  
  - [x] 10.2 Create line chart component for confidence scores
    - Create `src/components/charts/LineChart.jsx` using Chart.js
    - Display confidence score distribution or histogram
    - Implement hover tooltips and smooth animations on data updates
    - _Requirements: 4.3, 4.5, 4.7_
  
  - [x] 10.3 Create pie chart component (HD level)
    - Create `src/components/charts/PieChart.jsx` using Chart.js
    - Display prediction category breakdown
    - Implement interactive legend with clickable items to toggle data series
    - _Requirements: 4.4, 15.4, 15.5_
  
  - [x] 10.4 Implement chart interactivity (HD level)
    - Add zoom functionality using mouse wheel or pinch gesture
    - Add double-click to reset zoom
    - Implement cross-chart highlighting on hover
    - Persist zoom/filter preferences in localStorage
    - _Requirements: 15.1, 15.2, 15.3, 15.8, 15.10_
  
  - [ ]* 10.5 Write visual regression tests for charts
    - Test chart rendering with sample data
    - Test responsive behavior at different viewport sizes
    - _Requirements: 20.9_

- [x] 11. Frontend result display and real-time updates
  - [x] 11.1 Create prediction result display component
    - Create `src/components/PredictionResult.jsx` to display prediction, confidence score, risk level
    - Implement color-coded risk levels (green: safe, yellow: uncertain, red: dangerous)
    - Display highlighted suspicious keywords for text predictions
    - Display risk indicators for URL predictions
    - _Requirements: 2.10, 3.9_
  
  - [x] 11.2 Implement loading and progress indicators
    - Add loading spinner during API calls
    - Show progress updates for batch CSV processing
    - Update UI within 500ms of receiving response
    - Display timestamp of last update
    - _Requirements: 11.1, 11.2, 11.3, 11.8_
  
  - [x] 11.3 Implement auto-refresh for prediction list (HD level)
    - Add auto-refresh every 10 seconds for prediction history page
    - Provide toggle to enable/disable auto-refresh
    - Display offline indicator when network connection is lost
    - Implement request retry on connection restore
    - _Requirements: 11.4, 11.5, 11.9, 11.10_
  
  - [ ]* 11.4 Write integration tests for result display
    - Test result rendering with different prediction types
    - Test loading states and error handling
    - _Requirements: 20.2_

- [x] 12. Frontend prediction history and management
  - [x] 12.1 Create prediction history page
    - Create `src/pages/HistoryPage.jsx` with paginated table (20 items per page)
    - Display prediction metadata: timestamp, input type, model used, result summary
    - Implement search and filter by date or result type
    - Add click handler to navigate to detail page
    - _Requirements: 14.2, 14.3, 14.4, 14.8, 14.9_
  
  - [x] 12.2 Create prediction detail page
    - Create `src/pages/PredictionDetailPage.jsx` to show full prediction results
    - Display all prediction data, charts, and metadata
    - Add delete button with confirmation dialog
    - _Requirements: 14.4_
  
  - [x] 12.3 Implement delete functionality
    - Call DELETE API endpoint on confirmation
    - Remove item from list without page reload
    - Display success message
    - _Requirements: 14.5, 14.6, 14.7_
  
  - [ ]* 12.4 Write end-to-end tests for history management
    - Test pagination, search, and filter
    - Test delete functionality
    - _Requirements: 20.3_

- [x] 13. Frontend export functionality (HD level)
  - [x] 13.1 Implement export button and format selection
    - Add export button to prediction result pages
    - Provide format options: CSV, JSON, PDF
    - _Requirements: 12.1, 12.2_
  
  - [x] 13.2 Implement CSV and JSON export
    - Generate CSV file with all prediction results and headers
    - Generate JSON file with complete prediction data and metadata
    - Trigger browser download with timestamped filename
    - _Requirements: 12.3, 12.4, 12.7_
  
  - [x] 13.3 Implement chart export
    - Export charts as PNG or SVG images
    - Use Chart.js built-in export functionality
    - _Requirements: 12.6, 12.7_
  
  - [ ]* 13.4 Implement PDF export (optional for HD)
    - Generate PDF report with charts and summary statistics
    - Include metadata: export date, model version, parameters
    - _Requirements: 12.5, 12.9_

- [x] 14. Responsive design implementation
  - [x] 14.1 Implement responsive layout with CSS Grid/Flexbox
    - Apply responsive breakpoints: desktop (1024px+), tablet (768-1023px), mobile (<768px)
    - Implement desktop layout with sidebar navigation
    - Implement tablet layout with collapsible navigation
    - Implement mobile layout with hamburger menu
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
  
  - [x] 14.2 Optimize forms and charts for mobile
    - Stack form fields vertically with full width on mobile
    - Scale charts to fit viewport width while maintaining readability
    - Ensure touch targets are minimum 44x44 pixels
    - Handle device orientation changes within 300ms
    - _Requirements: 5.5, 5.6, 5.7, 5.8_
  
  - [ ]* 14.3 Write responsive design tests
    - Test layout at breakpoints: 375px, 768px, 1024px, 1440px
    - Verify no horizontal scroll on mobile
    - _Requirements: 20.9_

- [x] 15. Accessibility implementation
  - [x] 15.1 Implement semantic HTML and ARIA
    - Add alt text for all images and icons
    - Ensure all form inputs have associated label elements
    - Implement ARIA labels for dynamic content and custom components
    - Provide text alternatives or data tables for charts
    - _Requirements: 18.1, 18.2, 18.7, 18.8_
  
  - [x] 15.2 Implement keyboard navigation and focus management
    - Ensure all interactive elements are keyboard accessible
    - Display visible focus indicators (outline or ring)
    - Support screen reader announcements for status updates and errors
    - _Requirements: 18.3, 18.4, 18.9_
  
  - [x] 15.3 Implement color contrast and motion preferences
    - Ensure color contrast ratio of 4.5:1 for normal text, 3:1 for large text
    - Respect prefers-reduced-motion media query for animations
    - Ensure color is not the only indicator for status
    - _Requirements: 18.5, 18.6, 18.10_
  
  - [ ]* 15.4 Write accessibility tests
    - Test keyboard navigation through all interactive elements
    - Verify ARIA labels and screen reader compatibility
    - _Requirements: 20.3_

- [x] 16. Performance optimization
  - [x] 16.1 Optimize frontend bundle and loading
    - Implement code splitting for routes using React.lazy and Suspense
    - Reduce initial bundle size below 200KB
    - Implement lazy loading for below-the-fold images
    - Add loading="lazy" attribute to images
    - _Requirements: 19.3, 19.4_
  
  - [x] 16.2 Optimize API calls and rendering
    - Implement request debouncing for search and filter inputs (300ms)
    - Implement virtual scrolling for tables with >100 rows
    - Add request queuing for multiple simultaneous predictions
    - _Requirements: 19.7, 19.8, 11.7_
  
  - [x] 16.3 Optimize backend performance
    - Implement connection pooling for database queries
    - Add gzip compression for responses >1KB
    - Set caching headers for static assets (1 year expiration)
    - Ensure health check endpoint responds within 100ms
    - _Requirements: 19.6, 19.9, 19.5_
  
  - [ ]* 16.4 Write performance tests
    - Test First Contentful Paint and Time to Interactive
    - Verify bundle size is below 200KB
    - _Requirements: 19.1, 19.2_

- [x] 17. Model performance metrics display
  - [x] 17.1 Create metrics display component
    - Create `src/components/ModelMetrics.jsx` to show Accuracy, Precision, Recall, F1-Score
    - Add tooltips explaining each metric
    - Display model metadata: name, version, training date
    - Highlight best performing model based on F1-Score
    - _Requirements: 16.1, 16.2, 16.5, 16.7_
  
  - [x] 17.2 Implement confusion matrix visualization
    - Calculate confusion matrix for batch predictions
    - Render confusion matrix as heatmap using Chart.js or D3.js
    - _Requirements: 16.3, 16.4_
  
  - [x] 17.3 Add model comparison and warnings
    - Display model comparison table when multiple models available
    - Show warning message when F1-Score < 0.8
    - Add GET /api/models/metrics endpoint to backend
    - _Requirements: 16.6, 16.8, 16.9_
  
  - [ ]* 17.4 Write tests for metrics display
    - Test metrics calculation and display
    - Test warning thresholds
    - _Requirements: 20.1_

- [x] 18. Final integration and testing
  - [x] 18.1 Wire all components together
    - Integrate all forms, charts, and result displays into main pages
    - Connect all API calls to backend endpoints
    - Verify end-to-end flows: upload → predict → visualize → history
    - _Requirements: All requirements_
  
  - [x] 18.2 Create comprehensive error handling
    - Ensure all API errors display user-friendly messages
    - Implement global error boundary in React
    - Add fallback UI for component errors
    - _Requirements: 7.8_
  
  - [ ]* 18.3 Write end-to-end tests for critical flows
    - Test CSV upload → prediction → visualization flow
    - Test URL prediction → result display flow
    - Test text prediction → result display flow
    - Test prediction history → detail → delete flow
    - _Requirements: 20.3_
  
  - [ ]* 18.4 Run load testing
    - Verify system handles 100 concurrent users
    - Test batch processing with 1000 rows completes within 30 seconds
    - _Requirements: 20.10_

- [x] 19. Final checkpoint - Ensure all tests pass
  - Run all unit tests, integration tests, and end-to-end tests
  - Verify all acceptance criteria are met
  - Test application manually across desktop, tablet, and mobile
  - Ask the user if questions arise or if ready for deployment

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP delivery
- Each task references specific requirements for traceability
- Backend tasks (1-7) should be completed before frontend tasks (8-18)
- Testing tasks are sub-tasks to catch errors early during implementation
- Checkpoints ensure incremental validation at major milestones
- The design specifies React.js (JavaScript/TypeScript) for frontend and Python (FastAPI) for backend
- All AI models from Assignment 2 should be available in the project directory before starting implementation

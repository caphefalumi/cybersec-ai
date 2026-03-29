# Requirements Document

## Introduction

This document specifies the requirements for a full-stack cybersecurity AI web application that integrates machine learning models for fraud detection, phishing detection, and malware detection. The application consists of a React.js frontend, FastAPI backend, and AI model integration from Assignment 2. The system enables users to upload data (CSV files, URLs, SMS/Email text), receive real-time predictions, and visualize results through interactive charts.

## Glossary

- **Frontend**: The React.js client-side application that provides the user interface
- **Backend**: The FastAPI server-side application that processes requests and executes AI models
- **AI_Model**: Pre-trained machine learning models (Random Forest, XGBoost, Logistic Regression, DistilBERT) from Assignment 2
- **CSV_Upload**: File upload functionality for batch prediction on transaction or email data
- **Prediction_Service**: Backend service that preprocesses data, executes AI models, and returns predictions
- **Visualization_Component**: Frontend component that renders charts using D3.js, Chart.js, or Plotly.js
- **API_Endpoint**: RESTful endpoint exposed by the Backend for Frontend communication
- **Validation_Service**: Service that validates user input format and content before processing

## Requirements

### Requirement 1: CSV File Upload and Processing

**User Story:** As a security analyst, I want to upload CSV files containing transaction or email data, so that I can receive batch predictions on potential fraud or phishing attempts.

#### Acceptance Criteria

1. WHEN a user selects a CSV file through the upload form, THE Frontend SHALL validate the file extension is .csv
2. WHEN a valid CSV file is selected, THE Frontend SHALL display file metadata (name, size, row count preview)
3. WHEN the user submits the upload form, THE Frontend SHALL send the CSV file to the Backend via POST request to /api/upload endpoint
4. WHEN the Backend receives a CSV file, THE Backend SHALL verify the file is received correctly and log the reception
5. WHEN the CSV file is verified, THE Prediction_Service SHALL parse the CSV into a pandas DataFrame
6. WHEN parsing is complete, THE Prediction_Service SHALL validate required columns exist based on the selected model type
7. IF required columns are missing, THEN THE Backend SHALL return a 400 error with descriptive message listing missing columns
8. WHEN validation passes, THE Prediction_Service SHALL preprocess the data according to the AI_Model requirements
9. WHEN preprocessing is complete, THE Prediction_Service SHALL execute the AI_Model and generate predictions for each row
10. WHEN predictions are generated, THE Backend SHALL return results as JSON containing predictions, confidence scores, and summary statistics

### Requirement 2: URL Input and Validation

**User Story:** As a user, I want to input URLs for phishing detection, so that I can verify if a website is potentially malicious before visiting it.

#### Acceptance Criteria

1. THE Frontend SHALL provide a text input field for URL entry with placeholder text
2. WHEN a user types in the URL field, THE Frontend SHALL perform real-time format validation using regex pattern
3. WHEN the URL format is invalid, THE Frontend SHALL display an inline error message below the input field
4. WHEN the URL format is valid, THE Frontend SHALL enable the submit button
5. WHEN the user submits a valid URL, THE Frontend SHALL send a POST request to /api/predict/url endpoint
6. WHEN the Backend receives a URL, THE Validation_Service SHALL verify the URL format and protocol (http/https)
7. WHEN URL validation passes, THE Prediction_Service SHALL extract features from the URL (length, special characters, domain age, etc.)
8. WHEN feature extraction is complete, THE AI_Model SHALL classify the URL as legitimate or phishing
9. WHEN classification is complete, THE Backend SHALL return prediction result with confidence score and risk indicators
10. WHEN the Frontend receives the response, THE Visualization_Component SHALL display the result with color-coded risk level

### Requirement 3: SMS and Email Text Input

**User Story:** As a user, I want to input SMS or email text content, so that I can detect if the message is a phishing attempt.

#### Acceptance Criteria

1. THE Frontend SHALL provide a textarea input for SMS/Email content with minimum 10 characters
2. WHEN a user types in the textarea, THE Frontend SHALL display character count
3. WHEN the character count is below 10, THE Frontend SHALL disable the submit button
4. WHEN the user submits text content, THE Frontend SHALL send a POST request to /api/predict/text endpoint with content and type (sms or email)
5. WHEN the Backend receives text content, THE Prediction_Service SHALL clean and preprocess the text (lowercase, remove URLs, special characters)
6. WHEN preprocessing is complete, THE AI_Model SHALL tokenize the text using TF-IDF vectorization or DistilBERT tokenization
7. WHEN tokenization is complete, THE AI_Model SHALL classify the text as legitimate or phishing
8. WHEN classification is complete, THE Backend SHALL return prediction with confidence score and highlighted suspicious keywords
9. WHEN the Frontend receives the response, THE Visualization_Component SHALL display the result with highlighted text and risk assessment

### Requirement 4: Data Visualization with Multiple Chart Types

**User Story:** As a user, I want to see prediction results visualized through interactive charts, so that I can understand patterns and trends in the data.

#### Acceptance Criteria

1. THE Frontend SHALL implement at least 2 chart types for Pass level (3 for HD level) using D3.js, Chart.js, or Plotly.js
2. WHEN prediction results are received, THE Visualization_Component SHALL render a bar chart showing fraud vs legitimate distribution
3. WHEN prediction results contain confidence scores, THE Visualization_Component SHALL render a line chart or histogram showing confidence score distribution
4. FOR HD level, WHEN prediction results are displayed, THE Visualization_Component SHALL render a third chart type (pie chart, scatter plot, or heatmap)
5. WHEN a user hovers over chart elements, THE Visualization_Component SHALL display tooltips with detailed information
6. FOR HD level, WHEN a user interacts with charts, THE Visualization_Component SHALL support zoom and filtering capabilities
7. WHEN chart data updates, THE Visualization_Component SHALL animate transitions smoothly
8. THE Visualization_Component SHALL render charts responsively across desktop, tablet, and mobile viewports

### Requirement 5: Responsive Frontend Design

**User Story:** As a user, I want to access the application from any device, so that I can perform fraud detection on desktop, tablet, or mobile.

#### Acceptance Criteria

1. THE Frontend SHALL implement responsive layout using CSS Grid or Flexbox
2. WHEN the viewport width is 1024px or greater, THE Frontend SHALL display desktop layout with sidebar navigation
3. WHEN the viewport width is between 768px and 1023px, THE Frontend SHALL display tablet layout with collapsible navigation
4. WHEN the viewport width is below 768px, THE Frontend SHALL display mobile layout with hamburger menu
5. WHEN forms are displayed on mobile, THE Frontend SHALL stack form fields vertically with full width
6. WHEN charts are displayed on mobile, THE Frontend SHALL scale charts to fit viewport width while maintaining readability
7. WHEN the user rotates device orientation, THE Frontend SHALL adjust layout accordingly within 300ms
8. THE Frontend SHALL ensure touch targets are minimum 44x44 pixels on mobile devices

### Requirement 6: Backend API with Multiple HTTP Methods

**User Story:** As a developer, I want a RESTful API with multiple HTTP methods, so that I can perform CRUD operations on predictions and model configurations.

#### Acceptance Criteria

1. THE Backend SHALL implement at least 4 API endpoints using at least 2 different HTTP methods (GET, POST, PUT, DELETE)
2. THE Backend SHALL expose POST /api/upload endpoint for CSV file uploads
3. THE Backend SHALL expose POST /api/predict/url endpoint for URL predictions
4. THE Backend SHALL expose POST /api/predict/text endpoint for SMS/Email predictions
5. THE Backend SHALL expose GET /api/predictions endpoint to retrieve prediction history
6. THE Backend SHALL expose GET /api/predictions/{id} endpoint to retrieve specific prediction details
7. THE Backend SHALL expose DELETE /api/predictions/{id} endpoint to remove prediction records
8. FOR HD level, THE Backend SHALL expose PUT /api/models/config endpoint to update model configuration parameters
9. WHEN any endpoint is called, THE Backend SHALL validate request payload against expected schema
10. WHEN validation fails, THE Backend SHALL return appropriate HTTP status code (400, 404, 422) with error details

### Requirement 7: API Error Handling and Validation

**User Story:** As a user, I want clear error messages when something goes wrong, so that I can understand and fix the issue.

#### Acceptance Criteria

1. WHEN the Backend encounters an error, THE Backend SHALL return appropriate HTTP status codes (400, 404, 500)
2. WHEN a validation error occurs, THE Backend SHALL return 400 status with JSON containing field-specific error messages
3. WHEN a resource is not found, THE Backend SHALL return 404 status with descriptive message
4. WHEN an internal server error occurs, THE Backend SHALL return 500 status and log the full stack trace
5. WHEN the AI_Model fails to load, THE Backend SHALL return 503 status with message indicating service unavailable
6. WHEN file upload exceeds size limit, THE Backend SHALL return 413 status with maximum size information
7. WHEN request timeout occurs, THE Backend SHALL return 408 status after 30 seconds
8. WHEN the Frontend receives an error response, THE Frontend SHALL display user-friendly error message in a toast notification
9. THE Backend SHALL implement try-catch blocks around all AI_Model execution code
10. THE Backend SHALL log all errors to a structured logging system with timestamp, endpoint, and error details

### Requirement 8: AI Model Integration and Execution

**User Story:** As a system, I want to efficiently execute AI models on the server side, so that predictions are accurate and performant.

#### Acceptance Criteria

1. WHEN the Backend starts, THE Backend SHALL load all AI_Model files (Random Forest, XGBoost, Logistic Regression, DistilBERT) into memory
2. WHEN model loading fails, THE Backend SHALL log the error and prevent server startup
3. WHEN a prediction request is received, THE Prediction_Service SHALL select the appropriate AI_Model based on input type
4. WHEN CSV data is processed, THE Prediction_Service SHALL use Random Forest or XGBoost for credit card fraud detection
5. WHEN URL data is processed, THE Prediction_Service SHALL use Random Forest for phishing URL detection
6. WHEN text data is processed, THE Prediction_Service SHALL use Logistic Regression with TF-IDF or DistilBERT for phishing detection
7. WHEN the AI_Model executes, THE Prediction_Service SHALL complete prediction within 5 seconds for single inputs
8. WHEN batch predictions are requested, THE Prediction_Service SHALL process up to 1000 rows within 30 seconds
9. WHEN predictions are complete, THE Prediction_Service SHALL return confidence scores between 0 and 1
10. THE Prediction_Service SHALL cache model predictions for identical inputs for 1 hour to improve performance

### Requirement 9: Data Preprocessing and Postprocessing

**User Story:** As a system, I want to preprocess input data and postprocess predictions, so that the AI models receive clean data and users receive interpretable results.

#### Acceptance Criteria

1. WHEN CSV data is received, THE Prediction_Service SHALL handle missing values by imputing with median for numerical columns
2. WHEN CSV data contains categorical columns, THE Prediction_Service SHALL encode them using label encoding or one-hot encoding
3. WHEN numerical features are present, THE Prediction_Service SHALL apply StandardScaler normalization
4. WHEN text data is received, THE Prediction_Service SHALL convert to lowercase and remove special characters
5. WHEN URL data is received, THE Prediction_Service SHALL extract features (URL length, number of dots, presence of IP address)
6. WHEN AI_Model returns raw predictions, THE Prediction_Service SHALL convert to human-readable labels (Fraud/Legitimate, Phishing/Safe)
7. WHEN confidence scores are below 0.6, THE Prediction_Service SHALL flag predictions as uncertain
8. WHEN predictions are complete, THE Prediction_Service SHALL calculate summary statistics (total fraud count, fraud percentage)
9. WHEN batch predictions are processed, THE Prediction_Service SHALL identify top 10 highest risk items
10. THE Prediction_Service SHALL return preprocessing metadata (features used, scaling parameters) with predictions

### Requirement 10: API Documentation

**User Story:** As a developer, I want comprehensive API documentation, so that I can understand how to integrate with the backend.

#### Acceptance Criteria

1. THE Backend SHALL generate automatic API documentation using FastAPI's built-in OpenAPI support
2. THE Backend SHALL expose API documentation at /docs endpoint using Swagger UI
3. THE Backend SHALL expose alternative API documentation at /redoc endpoint using ReDoc
4. WHEN documentation is accessed, THE Backend SHALL display all available endpoints with HTTP methods
5. WHEN an endpoint is selected, THE Backend SHALL show request schema with required and optional fields
6. WHEN an endpoint is selected, THE Backend SHALL show response schema with example responses
7. WHEN an endpoint is selected, THE Backend SHALL show possible error responses with status codes
8. THE Backend SHALL document at least 4 endpoints with complete request/response examples
9. THE Backend SHALL include authentication requirements in documentation if authentication is implemented
10. THE Backend SHALL version the API documentation to match the API version (v1)

### Requirement 11: Real-Time Prediction Updates

**User Story:** As a user, I want to see prediction results update in real-time, so that I can monitor ongoing analysis without refreshing the page.

#### Acceptance Criteria

1. WHEN a prediction request is submitted, THE Frontend SHALL display a loading indicator
2. WHEN the Backend is processing, THE Frontend SHALL show progress updates if batch processing
3. WHEN predictions are complete, THE Frontend SHALL update the UI within 500ms of receiving the response
4. FOR HD level, WHEN new predictions are available, THE Frontend SHALL auto-refresh the prediction list every 10 seconds
5. FOR HD level, WHEN auto-refresh is enabled, THE Frontend SHALL provide a toggle to disable auto-refresh
6. WHEN charts are updated with new data, THE Visualization_Component SHALL animate the transition
7. WHEN multiple predictions are in progress, THE Frontend SHALL queue requests and process sequentially
8. THE Frontend SHALL display timestamp of last update in the UI
9. WHEN network connection is lost, THE Frontend SHALL display offline indicator and retry failed requests
10. WHEN connection is restored, THE Frontend SHALL automatically resume pending requests

### Requirement 12: Export Functionality for Predictions and Visualizations

**User Story:** As a user, I want to export prediction results and visualizations, so that I can share findings with my team or include in reports.

#### Acceptance Criteria

1. FOR HD level, WHEN prediction results are displayed, THE Frontend SHALL provide an export button
2. FOR HD level, WHEN the export button is clicked, THE Frontend SHALL offer format options (CSV, JSON, PDF)
3. FOR HD level, WHEN CSV export is selected, THE Frontend SHALL generate a CSV file containing all prediction results with headers
4. FOR HD level, WHEN JSON export is selected, THE Frontend SHALL generate a JSON file with complete prediction data including metadata
5. FOR HD level, WHEN PDF export is selected, THE Frontend SHALL generate a PDF report including charts and summary statistics
6. FOR HD level, WHEN chart export is requested, THE Visualization_Component SHALL export chart as PNG or SVG image
7. FOR HD level, WHEN export is complete, THE Frontend SHALL trigger browser download with timestamped filename
8. FOR HD level, THE Backend SHALL provide GET /api/export/{prediction_id} endpoint to generate export files
9. FOR HD level, WHEN export file is generated, THE Backend SHALL include metadata (export date, model version, parameters used)
10. FOR HD level, THE Frontend SHALL display export history with download links for previous exports

### Requirement 13: Form Validation and User Feedback

**User Story:** As a user, I want immediate feedback on form inputs, so that I can correct errors before submission.

#### Acceptance Criteria

1. WHEN a user interacts with any input field, THE Frontend SHALL validate input on blur event
2. WHEN validation fails, THE Frontend SHALL display inline error message in red text below the field
3. WHEN validation passes, THE Frontend SHALL display success indicator (green checkmark) next to the field
4. WHEN a required field is empty, THE Frontend SHALL display "This field is required" message
5. WHEN a URL field contains invalid format, THE Frontend SHALL display "Please enter a valid URL starting with http:// or https://"
6. WHEN a file upload exceeds size limit, THE Frontend SHALL display "File size must be less than 10MB"
7. WHEN CSV file has incorrect format, THE Frontend SHALL display "Please upload a valid CSV file with required columns: [column names]"
8. FOR HD level, WHEN a user types in text fields, THE Frontend SHALL provide dynamic feedback (character count, format hints)
9. WHEN form submission is in progress, THE Frontend SHALL disable submit button and show loading spinner
10. WHEN form submission completes, THE Frontend SHALL display success message and clear form fields

### Requirement 14: Prediction History and Management

**User Story:** As a user, I want to view my prediction history, so that I can track previous analyses and compare results over time.

#### Acceptance Criteria

1. WHEN a prediction is completed, THE Backend SHALL store the prediction record in a database or file system
2. WHEN the user navigates to history page, THE Frontend SHALL request prediction history from GET /api/predictions endpoint
3. WHEN prediction history is received, THE Frontend SHALL display results in a paginated table with 20 items per page
4. WHEN the user clicks on a prediction row, THE Frontend SHALL navigate to detail page showing full prediction results
5. WHEN the user clicks delete button, THE Frontend SHALL send DELETE request to /api/predictions/{id} endpoint
6. WHEN deletion is confirmed, THE Backend SHALL remove the prediction record and return 204 status
7. WHEN deletion is complete, THE Frontend SHALL remove the item from the list without page reload
8. THE Frontend SHALL display prediction metadata (timestamp, input type, model used, result summary) in the history table
9. THE Frontend SHALL provide search and filter functionality to find specific predictions by date or result type
10. THE Backend SHALL limit prediction history to last 100 records per user to manage storage

### Requirement 15: Interactive Chart Features

**User Story:** As a user, I want to interact with charts through zoom and filtering, so that I can explore data patterns in detail.

#### Acceptance Criteria

1. FOR HD level, WHEN a chart is displayed, THE Visualization_Component SHALL enable zoom functionality using mouse wheel or pinch gesture
2. FOR HD level, WHEN the user zooms into a chart, THE Visualization_Component SHALL update axis labels and data points accordingly
3. FOR HD level, WHEN the user double-clicks a chart, THE Visualization_Component SHALL reset zoom to default view
4. FOR HD level, WHEN a chart has multiple data series, THE Visualization_Component SHALL provide legend with clickable items
5. FOR HD level, WHEN a legend item is clicked, THE Visualization_Component SHALL toggle visibility of that data series
6. FOR HD level, WHEN a chart displays time-series data, THE Visualization_Component SHALL provide date range filter controls
7. FOR HD level, WHEN filter controls are adjusted, THE Visualization_Component SHALL update chart data within 300ms
8. FOR HD level, WHEN the user hovers over data points, THE Visualization_Component SHALL highlight related data across all charts
9. FOR HD level, WHEN the user selects a data range, THE Visualization_Component SHALL display summary statistics for selected range
10. FOR HD level, THE Visualization_Component SHALL persist user's zoom and filter preferences in browser localStorage

### Requirement 16: Model Performance Metrics Display

**User Story:** As a user, I want to see model performance metrics, so that I can understand the accuracy and reliability of predictions.

#### Acceptance Criteria

1. WHEN predictions are displayed, THE Frontend SHALL show model performance metrics (Accuracy, Precision, Recall, F1-Score)
2. WHEN the user clicks on a metric, THE Frontend SHALL display a tooltip explaining what the metric measures
3. WHEN batch predictions are complete, THE Backend SHALL calculate confusion matrix for the prediction set
4. WHEN confusion matrix is available, THE Visualization_Component SHALL render it as a heatmap
5. THE Backend SHALL include model metadata in prediction responses (model name, version, training date)
6. WHEN multiple models are available, THE Frontend SHALL display model comparison table
7. THE Frontend SHALL highlight the best performing model based on F1-Score
8. WHEN model performance is below threshold (F1 < 0.8), THE Frontend SHALL display warning message
9. THE Backend SHALL expose GET /api/models/metrics endpoint to retrieve current model performance statistics
10. THE Frontend SHALL display ROC-AUC curve when available for binary classification models

### Requirement 17: Security and Input Sanitization

**User Story:** As a system administrator, I want all user inputs sanitized, so that the application is protected from injection attacks and malicious content.

#### Acceptance Criteria

1. WHEN the Backend receives any text input, THE Validation_Service SHALL sanitize input to remove SQL injection patterns
2. WHEN the Backend receives file uploads, THE Validation_Service SHALL verify file type using magic bytes, not just extension
3. WHEN the Backend receives URLs, THE Validation_Service SHALL validate against SSRF attacks by blocking private IP ranges
4. WHEN the Frontend renders user-generated content, THE Frontend SHALL escape HTML special characters to prevent XSS
5. WHEN the Backend processes CSV files, THE Validation_Service SHALL limit file size to 10MB maximum
6. WHEN the Backend receives requests, THE Backend SHALL implement rate limiting of 100 requests per minute per IP
7. WHEN rate limit is exceeded, THE Backend SHALL return 429 status with retry-after header
8. THE Backend SHALL validate all request payloads against Pydantic schemas before processing
9. THE Backend SHALL implement CORS policy to allow requests only from authorized frontend origins
10. THE Backend SHALL log all failed validation attempts for security monitoring

### Requirement 18: Accessibility Compliance

**User Story:** As a user with disabilities, I want the application to be accessible, so that I can use all features with assistive technologies.

#### Acceptance Criteria

1. THE Frontend SHALL provide alt text for all images and icons
2. THE Frontend SHALL ensure all form inputs have associated label elements
3. THE Frontend SHALL implement keyboard navigation for all interactive elements
4. WHEN a user navigates with keyboard, THE Frontend SHALL display visible focus indicators
5. THE Frontend SHALL maintain color contrast ratio of at least 4.5:1 for normal text
6. THE Frontend SHALL maintain color contrast ratio of at least 3:1 for large text and UI components
7. THE Frontend SHALL implement ARIA labels for dynamic content and custom components
8. WHEN charts are displayed, THE Visualization_Component SHALL provide text alternatives or data tables
9. THE Frontend SHALL support screen reader announcements for status updates and errors
10. THE Frontend SHALL respect prefers-reduced-motion media query for users who prefer minimal animation

### Requirement 19: Performance Optimization

**User Story:** As a user, I want the application to load and respond quickly, so that I can complete tasks efficiently.

#### Acceptance Criteria

1. WHEN the Frontend loads, THE Frontend SHALL achieve First Contentful Paint within 1.5 seconds on 3G connection
2. WHEN the Frontend loads, THE Frontend SHALL achieve Time to Interactive within 3 seconds on 3G connection
3. WHEN the Frontend bundles JavaScript, THE Frontend SHALL implement code splitting to reduce initial bundle size below 200KB
4. WHEN the Frontend loads images, THE Frontend SHALL implement lazy loading for below-the-fold content
5. WHEN the Backend processes requests, THE Backend SHALL respond to health check endpoint within 100ms
6. WHEN the Backend executes AI models, THE Backend SHALL use connection pooling for database queries
7. WHEN the Frontend makes API calls, THE Frontend SHALL implement request debouncing for search and filter inputs
8. WHEN the Frontend renders large datasets, THE Frontend SHALL implement virtual scrolling for tables with more than 100 rows
9. THE Backend SHALL implement caching headers for static assets with 1 year expiration
10. THE Backend SHALL compress responses using gzip for payloads larger than 1KB

### Requirement 20: Testing and Quality Assurance

**User Story:** As a developer, I want comprehensive test coverage, so that I can ensure the application works correctly and prevent regressions.

#### Acceptance Criteria

1. THE Frontend SHALL implement unit tests for all utility functions with minimum 80% code coverage
2. THE Frontend SHALL implement integration tests for API communication and state management
3. THE Frontend SHALL implement end-to-end tests for critical user flows (upload, predict, visualize)
4. THE Backend SHALL implement unit tests for all Prediction_Service functions with minimum 80% code coverage
5. THE Backend SHALL implement integration tests for all API endpoints
6. THE Backend SHALL implement tests for error handling scenarios (invalid input, model failure, timeout)
7. THE Backend SHALL implement tests for AI_Model preprocessing and postprocessing functions
8. WHEN tests are run, THE Backend SHALL verify model loading and prediction accuracy against known test cases
9. THE Frontend SHALL implement visual regression tests for UI components
10. THE Backend SHALL implement load testing to verify system handles 100 concurrent users
